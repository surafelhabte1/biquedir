export function blobToDataUri(
  blob: Blob,
  mediaType = blob.type,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Could not read the evidence file."));
        return;
      }
      const separatorIndex = reader.result.indexOf(",");
      if (separatorIndex === -1) {
        reject(new Error("Could not read the evidence file."));
        return;
      }
      resolve(
        `data:${mediaType};base64,${reader.result.slice(separatorIndex + 1)}`,
      );
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error("Could not read the evidence file."));
    };
    reader.onabort = () => {
      reject(new Error("Reading the evidence file was aborted."));
    };
    reader.readAsDataURL(blob);
  });
}
