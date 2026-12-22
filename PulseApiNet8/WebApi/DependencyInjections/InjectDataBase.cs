using Application.Interfaces;
using Microsoft.EntityFrameworkCore;
using Office.DataBase;

namespace WebApi.DependencyInjections
{
	public static class InjectDataBase
	{
		public static void AddDataBase(this IServiceCollection services, IConfiguration configuration)
		{
#if DEBUG
            var connectionString = configuration.GetConnectionString("WebApiDatabase");
#else
    var connectionString = Environment.GetEnvironmentVariable("DATABASE_CONNECTION") 
        ?? throw new Exception("Connection string is not defined");
#endif

            services.AddDbContext<ApplicationContext>(options => options.UseNpgsql(connectionString));

            services.AddScoped<IDbContext>(provider => provider.GetService<ApplicationContext>());

		}
	}
}
