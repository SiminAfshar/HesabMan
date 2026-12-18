using System.Text.Encodings.Web;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Options;
using MimeKit;

namespace HesabeMan.Api.Features.Planning;

public sealed class EmailOptions
{
    public bool Enabled { get; set; }
    public string Host { get; set; } = string.Empty;
    public int Port { get; set; } = 587;
    public string Security { get; set; } = "StartTls";
    public string Username { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string FromAddress { get; set; } = string.Empty;
    public string FromName { get; set; } = "حساب‌من";
    public bool IsConfigured => Enabled && !string.IsNullOrWhiteSpace(Host)
        && Port is > 0 and <= 65535 && (Security == "StartTls" || Security == "SslOnConnect")
        && MailboxAddress.TryParse(FromAddress, out _) && !string.IsNullOrWhiteSpace(Username)
        && !string.IsNullOrWhiteSpace(Password);
}

public sealed class EmailSender(IOptions<EmailOptions> options)
{
    public bool IsConfigured => options.Value.IsConfigured;
    public async Task SendAsync(AppNotification row, CancellationToken cancellationToken)
    {
        var config = options.Value;
        if (!config.IsConfigured) throw new InvalidOperationException("Email is not configured.");
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(TimeSpan.FromSeconds(45));
        var message = new MimeMessage();
        var fromAddress = MailboxAddress.Parse(config.FromAddress).Address;
        message.From.Add(new MailboxAddress(config.FromName, fromAddress));
        message.To.Add(MailboxAddress.Parse(row.EmailTo!));
        message.Subject = row.Title.Replace('\r', ' ').Replace('\n', ' ');
        // A stable Message-Id helps operators trace retries; SMTP does not guarantee deduplication.
        message.MessageId = $"hesabman-{row.Id}@{fromAddress.Split('@')[^1]}";
        var body = HtmlEncoder.Default.Encode(row.Body).Replace("\n", "<br>");
        message.Body = new BodyBuilder
        {
            TextBody = row.Body + "\n\nحساب‌من — مدیریت اعلان‌ها از داخل برنامه",
            HtmlBody = "<div dir=\"rtl\" style=\"font-family:Tahoma,sans-serif;line-height:1.9\"><h2>"
                + HtmlEncoder.Default.Encode(row.Title) + "</h2><p>" + body
                + "</p><hr><small>حساب‌من — مدیریت اعلان‌ها از داخل برنامه</small></div>"
        }.ToMessageBody();
        using var client = new SmtpClient { Timeout = 45000 };
        await client.ConnectAsync(config.Host, config.Port,
            config.Security == "SslOnConnect" ? SecureSocketOptions.SslOnConnect : SecureSocketOptions.StartTls, timeout.Token);
        await client.AuthenticateAsync(config.Username, config.Password, timeout.Token);
        await client.SendAsync(message, timeout.Token);
        // Successful DATA acceptance is sufficient; a failed QUIT must not resend an accepted message.
        try { await client.DisconnectAsync(true, timeout.Token); }
        catch (Exception) when (!cancellationToken.IsCancellationRequested) { }
    }
}
