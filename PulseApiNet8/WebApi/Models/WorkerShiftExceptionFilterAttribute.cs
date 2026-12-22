using Application.Exceptions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace WebApi.Models;

public sealed class WorkerShiftExceptionFilterAttribute : ExceptionFilterAttribute
{
    public override void OnException(ExceptionContext context)
    {
        var (status, message) = context.Exception switch
        {
            UnauthorizedAccessException => (401, "Требуется авторизация."),
            NoAccessException => (403, "Нет доступа к смене работника."),
            NotFoundException => (404, "Запись не найдена."),
            ArgumentException ex => (400, ex.Message),
            _ => (500, "Не удалось сохранить или загрузить данные смены.")
        };
        if (status == 500)
            context.HttpContext.RequestServices.GetRequiredService<ILogger<WorkerShiftExceptionFilterAttribute>>()
                .LogError(context.Exception, "Worker shift request failed");
        context.Result = new ObjectResult(new { message }) { StatusCode = status };
        context.ExceptionHandled = true;
    }
}
