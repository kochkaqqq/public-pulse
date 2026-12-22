using Application.Interfaces;
using Domain;
using Microsoft.EntityFrameworkCore;

namespace WebApi.Services
{
    public static class DbInitializer
    {
        public static async Task SeedAsync(
            IDbContext context,
            IPasswordHasher passwordHasher,
            string? adminLogin,
            string? adminPassword)
        {
            Role? adminRole = await context.Roles.FirstOrDefaultAsync(r => r.Name == "Admin");

            if (adminRole == null)
            {
                adminRole = new Role { Name = "Admin", Description = "Administrator" };
                context.Roles.Add(adminRole);
                await context.SaveChangesAsync(CancellationToken.None);
            }

            if (!string.IsNullOrWhiteSpace(adminLogin) &&
                !string.IsNullOrWhiteSpace(adminPassword) &&
                !await context.Admins.AnyAsync())
            {
                var defaultAdmin = new Admin
                {
                    Login = adminLogin,
                    PasswordHash = passwordHasher.Hash(adminPassword),
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                };
                defaultAdmin.AdminRoles.Add(new AdminRole
                {
                    Admin = defaultAdmin,
                    Role = adminRole
                });
                context.Admins.Add(defaultAdmin);
                await context.SaveChangesAsync(CancellationToken.None);
            }
        }
    }
}
