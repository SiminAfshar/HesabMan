namespace HesabeMan.Api.Features.Planning;

public static class PlanningRegistration
{
    public static void AddPlanning(IServiceCollection services, IConfiguration configuration)
    {
        services.Configure<EmailOptions>(configuration.GetSection("Email"));
        services.AddTransient<EmailSender>();
        services.AddScoped<PlanningEngine>();
        services.AddHostedService<PlanningWorker>();
    }
}
