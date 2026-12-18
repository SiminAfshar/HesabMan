using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Identity;

namespace HesabeMan.Api.Features.Auth;

public class ApplicationUser : IdentityUser
{
    [MaxLength(100)]
    public string DisplayName { get; set; } = string.Empty;
}
