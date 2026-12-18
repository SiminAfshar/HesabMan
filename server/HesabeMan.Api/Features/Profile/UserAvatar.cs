using HesabeMan.Api.Features.Auth;

namespace HesabeMan.Api.Features.Profile;

public sealed class UserAvatar
{
    public string UserId { get; set; } = string.Empty;
    public ApplicationUser User { get; set; } = null!;
    public byte[] Content { get; set; } = [];
    public Guid Version { get; set; } = Guid.NewGuid();
}
