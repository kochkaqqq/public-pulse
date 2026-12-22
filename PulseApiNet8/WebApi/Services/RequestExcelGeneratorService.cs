using Application.Interfaces;
using ClosedXML.Excel;
using Microsoft.EntityFrameworkCore;

namespace WebApi.Services
{
    public class RequestExcelGeneratorService
    {
        private readonly IDbContext _dbContext;

        public RequestExcelGeneratorService(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<byte[]> GenerateExcelByRequestAsync(int requestId, CancellationToken ct)
        {
            var request = await _dbContext.Requests
                .Include(r => r.Client)
                .FirstOrDefaultAsync(r => r.RequestId == requestId, ct);

            if (request == null)
                throw new InvalidOperationException($"Request {requestId} not found");

            var experiences = await _dbContext.Experiences
                .Include(e => e.Report)
                .Where(e => e.Request.RequestId == requestId)
                .OrderByDescending(e => e.Date)
                .ToListAsync(ct);

            using var workbook = new XLWorkbook();
            var worksheet = workbook.Worksheets.Add("Отчет");

            // 1. Header info (Rows 1-4)
            worksheet.Cell(1, 1).Value = "Клиент";
            worksheet.Cell(1, 2).Value = request.Client?.Name ?? string.Empty;

            worksheet.Cell(2, 1).Value = "Запрос";
            worksheet.Cell(2, 2).Value = request.ReasonRequest ?? string.Empty;

            worksheet.Cell(3, 1).Value = "Дата поступления";
            worksheet.Cell(3, 2).Value = request.Date.ToString("dd.MM.yyyy");

            worksheet.Cell(4, 1).Value = "Всего выездов";
            worksheet.Cell(4, 2).Value = experiences.Count;

            var headerBgColor = XLColor.FromArgb(173, 216, 230); // 15128749 (#ADD8E6)

            // Styling labels in Col A (Клиент, Запрос, Дата поступления, Всего выездов)
            var headerLabels = worksheet.Range("A1:A4");
            headerLabels.Style.Font.Bold = true;
            headerLabels.Style.Fill.BackgroundColor = headerBgColor;

            // Row 5 is empty separator

            // 2. Table Header (Row 6)
            worksheet.Cell(6, 1).Value = "№";
            worksheet.Cell(6, 2).Value = "Дата";
            worksheet.Cell(6, 3).Value = "Задача";
            worksheet.Cell(6, 4).Value = "Выполнено";
            worksheet.Cell(6, 5).Value = "Оборудование и материалы";

            var tableHeader = worksheet.Range("A6:E6");
            tableHeader.Style.Font.Bold = true;
            tableHeader.Style.Fill.BackgroundColor = headerBgColor;
            tableHeader.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
            tableHeader.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;

            // 3. Data rows (Rows 7..N)
            int currentRow = 7;
            int itemIndex = 1;
            foreach (var exp in experiences)
            {
                worksheet.Cell(currentRow, 1).Value = itemIndex++;
                worksheet.Cell(currentRow, 2).Value = exp.Date.ToString("dd.MM.yyyy");
                worksheet.Cell(currentRow, 3).Value = exp.WorkPlan ?? string.Empty;

                var doneWork = !string.IsNullOrWhiteSpace(exp.Report?.DoneWork)
                    ? exp.Report.DoneWork
                    : (exp.DoneWork ?? string.Empty);
                worksheet.Cell(currentRow, 4).Value = doneWork;

                var usedMaterials = !string.IsNullOrWhiteSpace(exp.Report?.UsedMaterials)
                    ? exp.Report.UsedMaterials
                    : (exp.UsedMaterials ?? string.Empty);
                worksheet.Cell(currentRow, 5).Value = usedMaterials;

                currentRow++;
            }

            // 4. Borders and formatting for table
            int lastRow = currentRow > 7 ? currentRow - 1 : 6;
            var tableRange = worksheet.Range(6, 1, lastRow, 5);
            tableRange.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
            tableRange.Style.Border.InsideBorder = XLBorderStyleValues.Thin;
            tableRange.Style.Alignment.WrapText = true;

            if (currentRow > 7)
            {
                var dataRows = worksheet.Range(7, 1, lastRow, 5);
                dataRows.Style.Alignment.Vertical = XLAlignmentVerticalValues.Top;

                // Center align for № and Date columns in data
                worksheet.Range(7, 1, lastRow, 1).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
                worksheet.Range(7, 2, lastRow, 2).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
            }

            // 5. Column widths matching the template
            worksheet.Column(1).Width = 8;   // №
            worksheet.Column(2).Width = 16;  // Дата
            worksheet.Column(3).Width = 45;  // Задача
            worksheet.Column(4).Width = 60;  // Выполнено
            worksheet.Column(5).Width = 40;  // Оборудование и материалы

            using var memoryStream = new MemoryStream();
            workbook.SaveAs(memoryStream);
            return memoryStream.ToArray();
        }
    }
}
