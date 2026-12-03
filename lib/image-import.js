export async function imageFileFromUrl(value) {
  let imageUrl;
  try {
    imageUrl = new URL(value);
  } catch {
    throw new Error("Please enter a valid image URL.");
  }

  if (imageUrl.protocol !== "https:" && imageUrl.protocol !== "http:") {
    throw new Error("Only HTTP and HTTPS image URLs are supported.");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch(imageUrl.href, {
      signal: controller.signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (!response.ok) {
      throw new Error(`The image host returned ${response.status}.`);
    }

    const blob = await response.blob();
    const type = blob.type.split(";")[0].toLowerCase();
    const normalizedType = type === "image/jpg" ? "image/jpeg" : type;
    const extensions = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/gif": "gif",
    };

    const extension = extensions[normalizedType];
    if (!extension) {
      throw new Error("The URL must return a JPEG, PNG, WebP, or GIF image.");
    }

    const pathName = imageUrl.pathname.split("/").pop() || "";
    const safeName = pathName.replace(/[^A-Za-z0-9._-]/g, "_");
    const fileName = new RegExp(`\\.${extension}$`, "i").test(safeName)
      ? safeName
      : `remote-image.${extension}`;

    return new File([blob], fileName, { type: normalizedType });
  } finally {
    clearTimeout(timeout);
  }
}
