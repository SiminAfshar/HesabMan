using System.ComponentModel.DataAnnotations;
using HesabeMan.Api.Data;
using HesabeMan.Api.Features.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace HesabeMan.Api.Features.Profile;

[ApiController]
[Authorize]
[Route("api/profile")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class ProfileController(
    AppDbContext db,
    UserManager<ApplicationUser> userManager,
    SignInManager<ApplicationUser> signInManager) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetProfile(CancellationToken cancellationToken)
    {
        var user = await userManager.GetUserAsync(User);
        if (user is null) return Unauthorized();
        return Ok(await BuildProfile(user, cancellationToken));
    }

    [HttpPut]
    public async Task<IActionResult> UpdateProfile(UpdateProfileRequest request, CancellationToken cancellationToken)
    {
        var user = await userManager.GetUserAsync(User);
        if (user is null) return Unauthorized();
        if (string.IsNullOrWhiteSpace(request.DisplayName))
        {
            ModelState.AddModelError(nameof(request.DisplayName), "نام نمایشی را وارد کن.");
            return ValidationProblem(ModelState);
        }
        user.DisplayName = request.DisplayName.Trim();
        var result = await userManager.UpdateAsync(user);
        if (!result.Succeeded) return IdentityProblem(result);
        return Ok(await BuildProfile(user, cancellationToken));
    }

    [HttpPost("password")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ChangePassword(ChangePasswordRequest request)
    {
        var user = await userManager.GetUserAsync(User);
        if (user is null) return Unauthorized();
        var result = await userManager.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
        if (!result.Succeeded) return IdentityProblem(result);
        await signInManager.RefreshSignInAsync(user);
        return Ok(new { message = "رمز عبور تغییر کرد." });
    }

    [HttpGet("avatar")]
    public async Task<IActionResult> GetAvatar(CancellationToken cancellationToken)
    {
        var userId = userManager.GetUserId(User);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        var avatar = await db.UserAvatars.AsNoTracking().SingleOrDefaultAsync(x => x.UserId == userId, cancellationToken);
        if (avatar is null) return NotFound();
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        Response.Headers["Content-Security-Policy"] = "default-src 'none'; sandbox";
        return File(avatar.Content, "image/png");
    }

    [HttpPost("avatar")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(640 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 640 * 1024)]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> UploadAvatar([FromForm] IFormFile file, CancellationToken cancellationToken)
    {
        var user = await userManager.GetUserAsync(User);
        if (user is null) return Unauthorized();
        if (file.Length <= 0 || file.Length > AvatarPng.MaxBytes)
            return BadRequest(new { message = "حجم عکس آماده‌شده بیش از حد مجاز است." });
        using var uploaded = new MemoryStream();
        await file.CopyToAsync(uploaded, cancellationToken);
        if (!AvatarPng.TryPrepare(uploaded.ToArray(), out var content))
            return BadRequest(new { message = "عکس معتبر نیست؛ دوباره عکس را از داخل برنامه انتخاب کن." });

        var avatar = await db.UserAvatars.SingleOrDefaultAsync(x => x.UserId == user.Id, cancellationToken);
        if (avatar is null)
        {
            avatar = new UserAvatar { UserId = user.Id };
            db.UserAvatars.Add(avatar);
        }
        avatar.Content = content;
        avatar.Version = Guid.NewGuid();
        await db.SaveChangesAsync(cancellationToken);
        return Ok(await BuildProfile(user, cancellationToken));
    }

    [HttpDelete("avatar")]
    public async Task<IActionResult> DeleteAvatar(CancellationToken cancellationToken)
    {
        var user = await userManager.GetUserAsync(User);
        if (user is null) return Unauthorized();
        var avatar = await db.UserAvatars.SingleOrDefaultAsync(x => x.UserId == user.Id, cancellationToken);
        if (avatar is not null)
        {
            db.UserAvatars.Remove(avatar);
            await db.SaveChangesAsync(cancellationToken);
        }
        return Ok(await BuildProfile(user, cancellationToken));
    }

    private async Task<object> BuildProfile(ApplicationUser user, CancellationToken cancellationToken)
    {
        var version = await db.UserAvatars.AsNoTracking().Where(x => x.UserId == user.Id)
            .Select(x => (Guid?)x.Version).SingleOrDefaultAsync(cancellationToken);
        return new
        {
            id = user.Id,
            email = user.Email,
            displayName = user.DisplayName,
            avatarUrl = version.HasValue ? $"/api/profile/avatar?v={version.Value:N}" : null
        };
    }

    private IActionResult IdentityProblem(IdentityResult result)
    {
        foreach (var error in result.Errors)
            ModelState.AddModelError(string.Empty, error.Code switch
            {
                "PasswordMismatch" => "رمز فعلی درست نیست.",
                "PasswordTooShort" => "رمز جدید حداقل ۱۰ کاراکتر داشته باشد.",
                "PasswordRequiresDigit" => "رمز جدید باید عدد داشته باشد.",
                "PasswordRequiresLower" => "رمز جدید باید حرف کوچک انگلیسی داشته باشد.",
                "PasswordRequiresUpper" => "رمز جدید باید حرف بزرگ انگلیسی داشته باشد.",
                "PasswordRequiresNonAlphanumeric" => "رمز جدید باید علامت داشته باشد.",
                "ConcurrencyFailure" => "اطلاعات حساب تغییر کرده؛ صفحه را تازه کن و دوباره تلاش کن.",
                _ => error.Description
            });
        return ValidationProblem(ModelState);
    }
}

public sealed class UpdateProfileRequest
{
    [Required, StringLength(100)]
    public string DisplayName { get; set; } = string.Empty;
}

public sealed class ChangePasswordRequest
{
    [Required, StringLength(128)]
    public string CurrentPassword { get; set; } = string.Empty;
    [Required, StringLength(128, MinimumLength = 10)]
    public string NewPassword { get; set; } = string.Empty;
    [Required, StringLength(128), Compare(nameof(NewPassword), ErrorMessage = "تکرار رمز با رمز جدید یکسان نیست.")]
    public string ConfirmPassword { get; set; } = string.Empty;
}
