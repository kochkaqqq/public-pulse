using Application.Admins.Commands.CreateAdmin;
using Application.Admins.Commands.Login;
using Application.Admins.Commands.RefreshToken;
using Application.Workers.Commands.LoginWorker;
using Application.Interfaces;
using Domain.DTO.Auth;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("[controller]")]
    public class AuthController : ControllerBase
    {
        private readonly IMediator _mediator;
        private readonly ILogger<AuthController> _logger;
        private readonly IPasswordHasher _passwordHasher;
        private readonly IHostEnvironment _env;

        public AuthController(
            IMediator mediator,
            ILogger<AuthController> logger,
            IPasswordHasher passwordHasher,
            IHostEnvironment env)
        {
            _mediator = mediator;
            _logger = logger;
            _passwordHasher = passwordHasher;
            _env = env;
        }

        [HttpPost("login")]
        public async Task<IActionResult> Login([FromBody] LoginRequest request, CancellationToken cancellationToken)
        {
            try
            {
                var result = await _mediator.Send(new LoginCommand
                {
                    Login = request.Login,
                    Password = request.Password
                }, cancellationToken);
                return Ok(result);
            }
            catch (UnauthorizedAccessException ex)
            {
                _logger.LogError(ex.Message);
                return Unauthorized(ex.Message);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return BadRequest(ex.Message);
            }
        }

        [HttpPost("refresh")]
        public async Task<IActionResult> Refresh([FromBody] RefreshTokenRequest request, CancellationToken cancellationToken)
        {
            try
            {
                var result = await _mediator.Send(new RefreshTokenCommand
                {
                    AccessToken = request.AccessToken,
                    RefreshToken = request.RefreshToken
                }, cancellationToken);
                return Ok(result);
            }
            catch (UnauthorizedAccessException ex)
            {
                _logger.LogError(ex.Message);
                return Unauthorized(ex.Message);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return BadRequest(ex.Message);
            }
        }

        /// <summary>Mobile/field login by worker API key. Issues a JWT tied to the worker's unified Admin account.</summary>
        [HttpPost("login-worker")]
        public async Task<IActionResult> LoginWorker([FromBody] WorkerLoginRequest request, CancellationToken cancellationToken)
        {
            try
            {
                var result = await _mediator.Send(new LoginWorkerCommand
                {
                    ApiKey = request.ApiKey
                }, cancellationToken);
                return Ok(result);
            }
            catch (UnauthorizedAccessException ex)
            {
                _logger.LogError(ex.Message);
                return Unauthorized(ex.Message);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return BadRequest(ex.Message);
            }
        }

        [HttpPost("hash-password")]
        public IActionResult HashPassword([FromBody] HashPasswordRequest request)
        {
            if (!_env.IsDevelopment())
                return NotFound();

            var hash = _passwordHasher.Hash(request.Password);
            return Ok(new { hash });
        }

        [HttpPost("register")]
        [Authorize(Roles = "SuperAdmin")]
        public async Task<IActionResult> Register([FromBody] CreateAdminRequest request, CancellationToken cancellationToken)
        {
            try
            {
                var adminId = await _mediator.Send(new CreateAdminCommand
                {
                    Login = request.Login,
                    Password = request.Password,
                    RoleIds = request.RoleIds
                }, cancellationToken);
                return Ok(adminId);
            }
            catch (InvalidOperationException ex)
            {
                _logger.LogError(ex.Message);
                return Conflict(ex.Message);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return BadRequest(ex.Message);
            }
        }
    }
}
