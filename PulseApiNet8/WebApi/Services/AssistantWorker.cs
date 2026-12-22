using System.Diagnostics;
using Application.AiAssistant;
using Application.AiAssistant.Commands;
using Application.Chats;
using MediatR;
using Microsoft.Extensions.Options;
using Npgsql;

namespace WebApi.Services;

public sealed class AssistantWorker(IServiceScopeFactory scopes, IOptions<AssistantOptions> options,
    ILogger<AssistantWorker> logger) : BackgroundService
{
    protected override Task ExecuteAsync(CancellationToken stoppingToken)
        => Task.WhenAll(Enumerable.Range(0, options.Value.Parallelism).Select(_ => WorkAsync(stoppingToken)));

    private async Task WorkAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                if (options.Value.Enabled)
                {
                    using var scope = scopes.CreateScope();
                    var sender = scope.ServiceProvider.GetRequiredService<ISender>();
                    var lease = await sender.Send(new ClaimAssistantRunCommand(), stoppingToken);
                    if (lease != null)
                    {
                        logger.LogInformation("Assistant attempt started: RunId {RunId}; ChatId {ChatId}; QuestionMessageId {QuestionMessageId}; Attempt {Attempt}; Model {Model}; EndpointHost {EndpointHost}",
                            lease.RunId, lease.ChatId, lease.QuestionMessageId, lease.Attempt, options.Value.Model, options.Value.GetResponsesEndpoint().Authority);
                        var watch = Stopwatch.StartNew();
                        AssistantAnswer? answer = null; string? error = null; bool transient = false; TimeSpan? retryAfter = null;
                        using var budget = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken);
                        budget.CancelAfter(TimeSpan.FromSeconds(options.Value.AttemptTimeoutSeconds));
                        var orchestrator = scope.ServiceProvider.GetRequiredService<AssistantOrchestrator>();
                        try { answer = await orchestrator.ExecuteAsync(lease, budget.Token); }
                        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
                        catch (OperationCanceledException) {
                            error = "assistant_timeout"; transient = true;
                            logger.LogWarning("Assistant attempt timeout: RunId {RunId}; Stage {Stage}; Tool {Tool}; TimeoutSeconds {TimeoutSeconds}",
                                lease.RunId, orchestrator.Stage, orchestrator.CurrentTool, options.Value.AttemptTimeoutSeconds);
                        }
                        catch (AssistantModelException e) {
                            error = e.Code; transient = e.Transient; retryAfter = e.RetryAfter;
                            var d = e.Details;
                            logger.LogWarning("Assistant model failure: RunId {RunId}; Stage {Stage}; Tool {Tool}; ErrorCode {ErrorCode}; HttpStatus {HttpStatus}; RequestId {RequestId}; ProviderCode {ProviderCode}; ProviderType {ProviderType}; Parameter {Parameter}; NetworkError {NetworkError}; CauseType {CauseType}; ResponseStatus {ResponseStatus}; Retryable {Retryable}",
                                lease.RunId, orchestrator.Stage, orchestrator.CurrentTool, e.Code, d?.HttpStatus, d?.RequestId, d?.ProviderCode,
                                d?.ProviderType, d?.Parameter, d?.NetworkError, d?.CauseType, d?.ResponseStatus, e.Transient);
                        }
                        catch (ChatException e) {
                            error = e.Code;
                            logger.LogWarning("Assistant access/validation failure: RunId {RunId}; Stage {Stage}; Tool {Tool}; ErrorCode {ErrorCode}; HttpStatus {HttpStatus}",
                                lease.RunId, orchestrator.Stage, orchestrator.CurrentTool, e.Code, e.Status);
                        }
                        catch (Exception e) { error = "assistant_failed"; LogUnexpected(e, lease.RunId, orchestrator.Stage, orchestrator.CurrentTool); }
                        using var finishBudget = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken);
                        finishBudget.CancelAfter(TimeSpan.FromSeconds(15));
                        bool accepted;
                        try { accepted = await sender.Send(new FinishAssistantRunCommand(lease, answer, error, transient, retryAfter, watch.ElapsedMilliseconds, orchestrator.Usage), finishBudget.Token); }
                        catch (Exception e) when (!stoppingToken.IsCancellationRequested) { LogUnexpected(e, lease.RunId, "persisting_result", null); continue; }
                        logger.LogInformation("Assistant attempt finished: RunId {RunId}; ErrorCode {ErrorCode}; Persisted {Persisted}; DurationMs {DurationMs}; ModelCalls {ModelCalls}; ToolCalls {ToolCalls}; Tokens {InputTokens}/{OutputTokens}",
                            lease.RunId, error ?? "none", accepted, watch.ElapsedMilliseconds, orchestrator.Usage.ModelCalls, orchestrator.Usage.ToolCalls, orchestrator.Usage.InputTokens, orchestrator.Usage.OutputTokens);
                        continue;
                    }
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception e) { LogUnexpected(e, null, "claiming_run", null); }
            try { await Task.Delay(TimeSpan.FromSeconds(options.Value.PollSeconds), stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
        }
    }

    private void LogUnexpected(Exception error, Guid? runId, string stage, string? tool)
    {
        var cause = error.GetBaseException();
        // Exception.Message / ToString can contain SQL parameters, user text and provider bodies. Log stack frames and safe metadata separately.
        logger.LogError("Assistant unexpected failure: RunId {RunId}; Stage {Stage}; Tool {Tool}; ExceptionType {ExceptionType}; CauseType {CauseType}; SqlState {SqlState}; StackTrace {StackTrace}",
            runId, stage, tool, error.GetType().FullName, cause.GetType().FullName, (cause as PostgresException)?.SqlState, error.StackTrace);
    }
}
