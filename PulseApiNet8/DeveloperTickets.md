# Работа с тикетами через PostgreSQL

Открытые тикеты находятся в `public."DeveloperTickets"`. Сохраните идентификатор и версию строки из выборки, с которой начали работу.

```sql
SELECT "Id", "Title", "Description", "Priority", xmin::text AS review_version
FROM public."DeveloperTickets"
WHERE "Status" = 'open'
ORDER BY "CreatedAt" DESC, "Id" DESC;
```

После исправления запишите комментарий и переведите тикет на подтверждение одним запросом. Передайте `$1` как ID тикета, `$2` как сохранённую версию строки и `$3` как текст комментария.

```sql
UPDATE public."DeveloperTickets"
SET "DeveloperComment" = $3, "Status" = 'waitingApprove'
WHERE "Id" = $1 AND "Status" = 'open' AND xmin::text = $2
RETURNING "Id";
```

Если запрос вернул ноль строк, перечитайте тикет и проверьте его текущий статус и содержимое. SuperAdmin увидит обновление при следующей загрузке списка. Сохранение правок в тикете на подтверждении возвращает его в `open` и сохраняет комментарий.
