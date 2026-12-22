namespace Application.HelpFuncs
{
	public static class GetFileExtensionFunc
	{
		public static string GetFileExtension(string mimeType)
		{
			return mimeType.ToLower() switch
			{
				// Изображения
				"image/jpeg" => ".jpg",
				"image/png" => ".png",
				"image/gif" => ".gif",
				"image/bmp" => ".bmp",
				"image/svg+xml" => ".svg",
				"image/webp" => ".webp",
				"image/tiff" => ".tiff",

				// Видео
				"video/mp4" => ".mp4",
				"video/mpeg" => ".mpeg",
				"video/ogg" => ".ogv",
				"video/webm" => ".webm",
				"video/quicktime" => ".mov",
				"video/x-msvideo" => ".avi",
				"video/x-ms-wmv" => ".wmv",

				_ => ".bin"
			};
		}
	}
}
