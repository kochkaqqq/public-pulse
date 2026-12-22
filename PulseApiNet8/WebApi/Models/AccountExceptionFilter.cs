using Application.Accounts;
using Application.Exceptions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;

namespace WebApi.Models;

public class AccountExceptionFilter : IExceptionFilter
{
    public void OnException(ExceptionContext context)
    {
        var (status, message) = context.Exception switch
        {
            AccountValidationException e => (400, e.Message),
            AccountConflictException e => (409, e.Message),
            NoAccessException e => (403, e.Message),
            NotFoundException e => (404, e.Message),
            DbUpdateConcurrencyException => (409, "Аккаунт изменён другим пользователем. Обновите данные и повторите действие."),
            DbUpdateException e when e.InnerException is Npgsql.PostgresException { SqlState: "23505" }
                => (409, "Логин или привязка аккаунта уже используются. Обновите данные."),
            _ => (0, "")
        };
        if (status == 0) return;
        context.Result = new ObjectResult(new { message }) { StatusCode = status };
        context.ExceptionHandled = true;
    }
}
