// Managed dimension parsing without System.Drawing
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Wordprocessing;
using Microsoft.EntityFrameworkCore;
using Application.Interfaces;
using A = DocumentFormat.OpenXml.Drawing;
using DW = DocumentFormat.OpenXml.Drawing.Wordprocessing;
using PIC = DocumentFormat.OpenXml.Drawing.Pictures;
using System.Text;

namespace WebApi.Services
{
    public class ActGeneratorService
    {
        private readonly IWebHostEnvironment _env;
        private readonly IDbContext _dbContext;
        private readonly IS3Service _s3Service;

        public ActGeneratorService(IWebHostEnvironment env, IDbContext dbContext, IS3Service s3Service)
        {
            _env = env;
            _dbContext = dbContext;
            _s3Service = s3Service;
        }

        public async Task<byte[]> GenerateActByExperience(int experienceId, CancellationToken ct)
        {
            var experience = await _dbContext.Experiences
                .Include(e => e.Request).ThenInclude(req => req.Client)
                .Include(e => e.Workers)
                .Include(e => e.CheckList).ThenInclude(cl => cl.Items)
                .FirstOrDefaultAsync(e => e.ExperienceId == experienceId, ct);

            if (experience == null)
                throw new InvalidOperationException($"Experience {experienceId} not found");

            var report = await _dbContext.Reports
                .Include(r => r.MediaFiles)
                .FirstOrDefaultAsync(r => r.ExperienceId == experienceId, ct);

            var templatePath = Path.Combine(_env.ContentRootPath, "act_template.docx");
            if (!File.Exists(templatePath))
                throw new FileNotFoundException($"Template not found: {templatePath}");

            var timeStartStr = report?.StartTime?.ToString("HH:mm") ?? "";
            var timeEndStr = report?.EndTime?.ToString("HH:mm") ?? "______";

            var reportIdStr = report != null ? report.ReportId.ToString() : $"выезд №{experience.ExperienceId}";
            var usedMaterials = report?.UsedMaterials ?? "";
            var doneWork = report?.DoneWork ?? "";

            string isDoneWork, remainWork;
            if (report != null)
            {
                if (report.IsWorkDone)
                {
                    isDoneWork = "выполнены";
                    remainWork = "";
                }
                else
                {
                    isDoneWork = "не выполнены, что необходимо доделать:";
                    remainWork = report.RemainWork ?? "";
                }
            }
            else
            {
                if (experience.IsWorkDone)
                {
                    isDoneWork = "выполнены";
                    remainWork = "";
                }
                else
                {
                    isDoneWork = "не выполнены, что необходимо доделать:";
                    remainWork = experience.RemainWork ?? "";
                }
            }

            var checkListStr = FormatCheckList(experience.CheckList);

            var replacements = new Dictionary<string, string>
            {
                { "<report id>", reportIdStr },
                { "<date>", experience.Date.ToString("dd.MM.yyyy") },
                { "<client name>", experience.Request?.Client?.Name ?? "" },
                { "<client address>", experience.Request?.Client?.Address ?? "" },
                { "<client contact>", experience.Request?.Client?.Contact ?? "" },
                { "<workplan>", experience.WorkPlan ?? "" },
                { "<reason>", experience.Request?.ReasonRequest ?? "" },
                { "<workers>", string.Join(", ", experience.Workers.Select(w => w.Name)) },
                { "<tst>", timeStartStr },
                { "<tend>", timeEndStr },
                { "<used materials>", usedMaterials },
                { "<done work>", doneWork },
                { "<is done work>", isDoneWork },
                { "<remain work>", remainWork },
                { "<checklist>", checkListStr },
                { "<CheckList>", checkListStr },
                { "<check list>", checkListStr },
            };

            byte[] templateBytes = await File.ReadAllBytesAsync(templatePath, ct);
            using var ms = new MemoryStream();
            await ms.WriteAsync(templateBytes, ct);

            using var wordDoc = WordprocessingDocument.Open(ms, true);
            var mainPart = wordDoc.MainDocumentPart!;
            ReplaceCheckListPlaceholders(mainPart.Document.Body!, experience.CheckList);
            ReplaceText(mainPart.Document.Body!, replacements);

            if (mainPart.HeaderParts != null)
            {
                foreach (var headerPart in mainPart.HeaderParts)
                    ReplaceText(headerPart.Header, replacements);
            }
            if (mainPart.FooterParts != null)
            {
                foreach (var footerPart in mainPart.FooterParts)
                    ReplaceText(footerPart.Footer, replacements);
            }

            if (report?.MediaFiles != null)
                await EmbedImages(mainPart, report.MediaFiles, ct);

            mainPart.Document.Save();
            wordDoc.Save();
            wordDoc.Dispose();
            return ms.ToArray();
        }

        public async Task<byte[]> GenerateAct(int reportId, CancellationToken ct)
        {
            var report = await _dbContext.Reports
                .Include(r => r.Experience).ThenInclude(e => e.Request).ThenInclude(req => req.Client)
                .Include(r => r.Experience).ThenInclude(e => e.Workers)
                .Include(r => r.Experience).ThenInclude(e => e.CheckList).ThenInclude(cl => cl.Items)
                .Include(r => r.Experience).ThenInclude(e => e.WorkerReportInfos)
                .Include(r => r.MediaFiles)
                .FirstOrDefaultAsync(r => r.ReportId == reportId, ct);

            if (report == null)
                throw new InvalidOperationException($"Report {reportId} not found");

            var templatePath = Path.Combine(_env.ContentRootPath, "act_template.docx");
            if (!File.Exists(templatePath))
                throw new FileNotFoundException($"Template not found: {templatePath}");

            var timeStartStr = report.StartTime?.ToString("HH:mm") ?? "";
            var timeEndStr = report.EndTime?.ToString("HH:mm") ?? "______";

            var checkListStr = FormatCheckList(report.Experience?.CheckList);

            var replacements = new Dictionary<string, string>
            {
                { "<report id>", report.ReportId.ToString() },
                { "<date>", report.Experience.Date.ToString("dd.MM.yyyy") },
                { "<client name>", report.Experience.Request?.Client?.Name ?? "" },
                { "<client address>", report.Experience.Request?.Client?.Address ?? "" },
                { "<client contact>", report.Experience.Request?.Client?.Contact ?? "" },
                { "<workplan>", report.Experience.WorkPlan ?? "" },
                { "<reason>", report.Experience.Request?.ReasonRequest ?? "" },
                { "<workers>", string.Join(", ", report.Experience.Workers.Select(w => w.Name)) },
                { "<tst>", timeStartStr },
                { "<tend>", timeEndStr },
                { "<used materials>", report.UsedMaterials ?? "" },
                { "<done work>", report.DoneWork ?? "" },
                { "<checklist>", checkListStr },
                { "<CheckList>", checkListStr },
                { "<check list>", checkListStr },
            };

            if (report.IsWorkDone)
            {
                replacements["<is done work>"] = "выполнены";
                replacements["<remain work>"] = "";
            }
            else
            {
                replacements["<is done work>"] = "не выполнены, что необходимо доделать:";
                replacements["<remain work>"] = report.RemainWork ?? "";
            }

            byte[] templateBytes = await File.ReadAllBytesAsync(templatePath, ct);
            using var ms = new MemoryStream();
            await ms.WriteAsync(templateBytes, ct);

            using var wordDoc = WordprocessingDocument.Open(ms, true);
            var mainPart = wordDoc.MainDocumentPart!;
            ReplaceCheckListPlaceholders(mainPart.Document.Body!, report.Experience?.CheckList);
            ReplaceText(mainPart.Document.Body!, replacements);

            if (mainPart.HeaderParts != null)
            {
                foreach (var headerPart in mainPart.HeaderParts)
                    ReplaceText(headerPart.Header, replacements);
            }
            if (mainPart.FooterParts != null)
            {
                foreach (var footerPart in mainPart.FooterParts)
                    ReplaceText(footerPart.Footer, replacements);
            }

            if (report.MediaFiles != null)
                await EmbedImages(mainPart, report.MediaFiles, ct);

            mainPart.Document.Save();
            wordDoc.Save();
            wordDoc.Dispose();
            return ms.ToArray();
        }

        private static void ReplaceCheckListPlaceholders(OpenXmlElement element, Domain.ExperienceCheckList? checkList)
        {
            var paragraphsToReplace = new List<Paragraph>();
            foreach (var paragraph in element.Descendants<Paragraph>())
            {
                var textElements = paragraph.Descendants<Text>().ToList();
                if (textElements.Count == 0)
                    continue;

                var fullText = string.Concat(textElements.Select(t => t.Text));
                if (fullText.Contains("<checklist>", StringComparison.OrdinalIgnoreCase) ||
                    fullText.Contains("<check list>", StringComparison.OrdinalIgnoreCase))
                {
                    paragraphsToReplace.Add(paragraph);
                }
            }

            foreach (var paragraph in paragraphsToReplace)
            {
                if (checkList != null && checkList.Items != null && checkList.Items.Count > 0)
                {
                    var table = CreateOpenXmlCheckListTable(checkList);
                    paragraph.Parent?.InsertAfter(table, paragraph);
                    paragraph.Remove();
                }
                else
                {
                    paragraph.Remove();
                }
            }
        }

        private static Table CreateOpenXmlCheckListTable(Domain.ExperienceCheckList checkList)
        {
            var table = new Table();

            int eqCount = checkList.EquipmentWorkedCount;
            if (checkList.EquipmentNames != null && checkList.EquipmentNames.Count > eqCount)
                eqCount = checkList.EquipmentNames.Count;

            var headers = new List<string> { "Параметр", "Значение", "Примечание" };
            for (int i = 0; i < eqCount; i++)
            {
                string name = (checkList.EquipmentNames != null && i < checkList.EquipmentNames.Count && !string.IsNullOrWhiteSpace(checkList.EquipmentNames[i]))
                    ? checkList.EquipmentNames[i]
                    : $"Оборудование {i + 1}";
                headers.Add(name);
            }

            var tableProperties = new TableProperties(
                new TableWidth { Width = "5000", Type = TableWidthUnitValues.Pct },
                new TableBorders(
                    new TopBorder { Val = BorderValues.Single, Size = 4, Color = "CCCCCC" },
                    new BottomBorder { Val = BorderValues.Single, Size = 4, Color = "CCCCCC" },
                    new LeftBorder { Val = BorderValues.Single, Size = 4, Color = "CCCCCC" },
                    new RightBorder { Val = BorderValues.Single, Size = 4, Color = "CCCCCC" },
                    new InsideHorizontalBorder { Val = BorderValues.Single, Size = 4, Color = "E5E5E5" },
                    new InsideVerticalBorder { Val = BorderValues.Single, Size = 4, Color = "E5E5E5" }
                ),
                new TableCellMarginDefault(
                    new TopMargin { Width = "80" },
                    new BottomMargin { Width = "80" },
                    new TableCellLeftMargin { Width = 120, Type = TableWidthValues.Dxa },
                    new TableCellRightMargin { Width = 120, Type = TableWidthValues.Dxa }
                )
            );
            table.AppendChild(tableProperties);

            var headerRow = new TableRow();
            headerRow.AppendChild(new TableRowProperties(new TableHeader()));
            foreach (var h in headers)
            {
                headerRow.AppendChild(CreateTableCell(h, isHeader: true));
            }
            table.AppendChild(headerRow);

            foreach (var item in checkList.Items)
            {
                var row = new TableRow();
                row.AppendChild(CreateTableCell(item.Name, isHeader: false));
                row.AppendChild(CreateTableCell(FormatCheckListValue(item.ValueType, item.Value), isHeader: false));
                row.AppendChild(CreateTableCell(string.IsNullOrWhiteSpace(item.Notes) ? "—" : item.Notes, isHeader: false));

                for (int eqIdx = 0; eqIdx < eqCount; eqIdx++)
                {
                    string? eqVal = (item.EquipmentValues != null && eqIdx < item.EquipmentValues.Count)
                        ? item.EquipmentValues[eqIdx]
                        : null;
                    row.AppendChild(CreateTableCell(FormatCheckListValue(item.ValueType, eqVal), isHeader: false));
                }

                table.AppendChild(row);
            }

            return table;
        }

        private static TableCell CreateTableCell(string text, bool isHeader)
        {
            var cellProps = new TableCellProperties();
            if (isHeader)
            {
                cellProps.AppendChild(new Shading { Val = ShadingPatternValues.Clear, Fill = "F2F4F7" });
            }

            var runProps = new RunProperties();
            if (isHeader)
                runProps.AppendChild(new Bold());
            runProps.AppendChild(new FontSize { Val = "18" }); // 9pt
            runProps.AppendChild(new RunFonts { Ascii = "Arial", HighAnsi = "Arial" });

            var paragraph = new Paragraph(
                new ParagraphProperties(new SpacingBetweenLines { Before = "40", After = "40", Line = "240", LineRule = LineSpacingRuleValues.Auto }),
                new Run(runProps, new Text(text ?? "") { Space = SpaceProcessingModeValues.Preserve })
            );

            return new TableCell(cellProps, paragraph);
        }

        private static string FormatCheckList(Domain.ExperienceCheckList? checkList)
        {
            if (checkList == null || checkList.Items == null || checkList.Items.Count == 0)
                return "";

            var sb = new StringBuilder();

            if (checkList.EquipmentWorkedCount > 0 && checkList.EquipmentNames != null && checkList.EquipmentNames.Count > 0)
            {
                var names = string.Join(", ", checkList.EquipmentNames.Select((n, idx) => $"{idx + 1}. {n}"));
                sb.AppendLine($"Проверено оборудования ({checkList.EquipmentWorkedCount} шт.): {names}");
                sb.AppendLine();
            }

            for (int i = 0; i < checkList.Items.Count; i++)
            {
                var item = checkList.Items[i];
                string valStr = FormatCheckListValue(item.ValueType, item.Value);
                sb.AppendLine($"{i + 1}. {item.Name}: {valStr}");

                if (!string.IsNullOrWhiteSpace(item.Notes))
                {
                    sb.AppendLine($"   Примечания: {item.Notes}");
                }

                if (checkList.EquipmentWorkedCount > 0 && checkList.EquipmentNames != null && item.EquipmentValues != null)
                {
                    for (int eqIdx = 0; eqIdx < checkList.EquipmentNames.Count; eqIdx++)
                    {
                        var eqName = checkList.EquipmentNames[eqIdx];
                        var eqVal = eqIdx < item.EquipmentValues.Count ? item.EquipmentValues[eqIdx] : null;
                        var eqValStr = FormatCheckListValue(item.ValueType, eqVal);
                        sb.AppendLine($"   • {eqName}: {eqValStr}");
                    }
                }
            }
            return sb.ToString().TrimEnd();
        }

        private static string FormatCheckListValue(Domain.enums.CheckListValueType valueType, string? value)
        {
            if (string.IsNullOrWhiteSpace(value))
                return "—";

            if (valueType == Domain.enums.CheckListValueType.Bool)
            {
                if (string.Equals(value, "true", StringComparison.OrdinalIgnoreCase) || value == "1")
                    return "Да";
                if (string.Equals(value, "false", StringComparison.OrdinalIgnoreCase) || value == "0")
                    return "Нет";
            }

            return value;
        }

        private static void ReplaceText(OpenXmlElement element, Dictionary<string, string> replacements)
        {
            foreach (var paragraph in element.Descendants<Paragraph>())
            {
                var textElements = paragraph.Descendants<Text>().ToList();
                if (textElements.Count == 0)
                    continue;

                var fullText = string.Concat(textElements.Select(t => t.Text));
                var newText = fullText;
                var needsReplacement = false;

                foreach (var kvp in replacements)
                {
                    if (fullText.Contains(kvp.Key))
                    {
                        newText = newText.Replace(kvp.Key, kvp.Value);
                        needsReplacement = true;
                    }
                }

                if (!needsReplacement)
                    continue;

                var normalizedLines = newText.Replace("\r\n", "\n").Replace("\r", "\n").Split('\n');
                if (normalizedLines.Length > 1 && textElements[0].Parent is Run parentRun)
                {
                    textElements[0].Text = normalizedLines[0];
                    textElements[0].Space = SpaceProcessingModeValues.Preserve;
                    for (int i = 1; i < textElements.Count; i++)
                    {
                        textElements[i].Text = "";
                    }

                    OpenXmlElement lastElem = textElements[0];
                    for (int i = 1; i < normalizedLines.Length; i++)
                    {
                        var br = new Break();
                        var textNode = new Text(normalizedLines[i]) { Space = SpaceProcessingModeValues.Preserve };
                        parentRun.InsertAfter(br, lastElem);
                        parentRun.InsertAfter(textNode, br);
                        lastElem = textNode;
                    }
                }
                else
                {
                    textElements[0].Text = newText;
                    textElements[0].Space = SpaceProcessingModeValues.Preserve;
                    for (int i = 1; i < textElements.Count; i++)
                    {
                        textElements[i].Text = "";
                    }
                }
            }
        }

        private async Task EmbedImages(MainDocumentPart mainPart, List<Domain.MediaFile> mediaFiles, CancellationToken ct)
        {
            foreach (var mediaFile in mediaFiles)
            {
                if (mediaFile == null || string.IsNullOrEmpty(mediaFile.MimeType) || !mediaFile.MimeType.Contains("image"))
                    continue;

                byte[] imageBytes;
                try
                {
                    imageBytes = await GetImageBytes(mediaFile, ct);
                }
                catch
                {
                    continue;
                }

                if (imageBytes == null || imageBytes.Length == 0)
                    continue;

                var imagePart = mainPart.AddImagePart(ImagePartType.Jpeg);
                using (var stream = new MemoryStream(imageBytes))
                {
                    imagePart.FeedData(stream);
                }

                var relationshipId = mainPart.GetIdOfPart(imagePart);
                AddImageToBody(mainPart, relationshipId, imageBytes, mediaFile.Description);
            }
        }

        private async Task<byte[]> GetImageBytes(Domain.MediaFile mediaFile, CancellationToken ct)
        {
            if (!string.IsNullOrEmpty(mediaFile.FileLink))
            {
                return await _s3Service.DownloadFileAsync(mediaFile.FileLink);
            }
            else
            {
                var uploadsFolder = Path.Combine(_env.ContentRootPath, "Uploads");
                var files = Directory.GetFiles(uploadsFolder, $"{mediaFile.Name}.*");
                if (files.Length == 0)
                    throw new FileNotFoundException($"Image file not found: {mediaFile.Name}");
                return await File.ReadAllBytesAsync(files[0], ct);
            }
        }

        private static void AddImageToBody(MainDocumentPart mainPart, string relationshipId, byte[] imageBytes, string? description = null)
        {
            var (width, height) = GetImageDimensions(imageBytes);
            int iWidth = width;
            int iHeight = height;

            iWidth = (int)Math.Round((decimal)iWidth * 1000);
            iHeight = (int)Math.Round((decimal)iHeight * 1000);

            var element =
                new Drawing(
                    new DW.Inline(
                        new DW.Extent()
                        {
                            Cx = iWidth,
                            Cy = iHeight
                        },
                        new DW.EffectExtent()
                        {
                            LeftEdge = 0L,
                            TopEdge = 0L,
                            RightEdge = 0L,
                            BottomEdge = 0L
                        },
                        new DW.DocProperties()
                        {
                            Id = (UInt32Value)1U,
                            Name = "Picture 1"
                        },
                        new DW.NonVisualGraphicFrameDrawingProperties(
                            new A.GraphicFrameLocks() { NoChangeAspect = true }),
                        new A.Graphic(
                            new A.GraphicData(
                                new PIC.Picture(
                                    new PIC.NonVisualPictureProperties(
                                        new PIC.NonVisualDrawingProperties()
                                        {
                                            Id = (UInt32Value)0U,
                                            Name = "Image.jpg"
                                        },
                                        new PIC.NonVisualPictureDrawingProperties()),
                                    new PIC.BlipFill(
                                        new A.Blip(
                                            new A.BlipExtensionList(
                                                new A.BlipExtension()
                                                {
                                                    Uri = "{28A0092B-C50C-407E-A947-70E740481C1C}"
                                                })
                                        )
                                        {
                                            Embed = relationshipId,
                                            CompressionState = A.BlipCompressionValues.Print
                                        },
                                        new A.Stretch(new A.FillRectangle())),
                                    new PIC.ShapeProperties(
                                        new A.Transform2D(
                                            new A.Offset() { X = 0L, Y = 0L },
                                            new A.Extents() { Cx = iWidth, Cy = iHeight }),
                                        new A.PresetGeometry(new A.AdjustValueList())
                                        {
                                            Preset = A.ShapeTypeValues.Rectangle
                                        })
                                )
                            )
                            {
                                Uri = "http://schemas.openxmlformats.org/drawingml/2006/picture"
                            })
                    )
                    {
                        DistanceFromTop = (UInt32Value)0U,
                        DistanceFromBottom = (UInt32Value)0U,
                        DistanceFromLeft = (UInt32Value)0U,
                        DistanceFromRight = (UInt32Value)0U,
                        EditId = "50D07946"
                    });

            mainPart.Document.Body!.AppendChild(new Paragraph(new Run(element)));

            if (!string.IsNullOrWhiteSpace(description))
            {
                var captionParagraph = new Paragraph(
                    new ParagraphProperties(
                        new SpacingBetweenLines() { After = "160", Before = "40" }
                    ),
                    new Run(
                        new RunProperties(
                            new RunFonts() { Ascii = "Arial", HighAnsi = "Arial", ComplexScript = "Arial" },
                            new FontSize() { Val = "20" },
                            new Color() { Val = "333333" },
                            new Italic()
                        ),
                        new Text(description.Trim())
                    )
                );
                mainPart.Document.Body!.AppendChild(captionParagraph);
            }
        }

        private static (int width, int height) GetImageDimensions(byte[] bytes)
        {
            if (bytes == null || bytes.Length < 8) return (800, 600);

            // PNG
            if (bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47)
            {
                if (bytes.Length >= 24)
                {
                    int width = (bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19];
                    int height = (bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23];
                    return (width, height);
                }
            }

            // JPEG
            if (bytes[0] == 0xFF && bytes[1] == 0xD8)
            {
                int offset = 2;
                while (offset < bytes.Length - 1)
                {
                    if (bytes[offset] != 0xFF) break;
                    while (bytes[offset] == 0xFF && offset < bytes.Length - 1) offset++;
                    byte marker = bytes[offset];
                    offset++;
                    if (offset >= bytes.Length - 2) break;
                    int length = (bytes[offset] << 8) | bytes[offset + 1];

                    // SOF markers (Start Of Frame)
                    if ((marker >= 0xC0 && marker <= 0xC3) ||
                        (marker >= 0xC5 && marker <= 0xC7) ||
                        (marker >= 0xC9 && marker <= 0xCB) ||
                        (marker >= 0xCD && marker <= 0xCF))
                    {
                        if (offset + 7 < bytes.Length)
                        {
                            int height = (bytes[offset + 3] << 8) | bytes[offset + 4];
                            int width = (bytes[offset + 5] << 8) | bytes[offset + 6];
                            return (width, height);
                        }
                    }
                    offset += length;
                }
            }

            return (800, 600); // Default if parsing fails
        }
    }
}
