const CHAR_MAP = {
  ə: "e",
  ı: "i",
  ş: "s",
  ç: "c",
  ö: "o",
  ü: "u",
  ğ: "g",
  İ: "i",
};

function slugify(value) {
  return String(value || "")
    .trim()
    // Map special letters before lowercasing, because lowercasing "İ"
    // produces "i" plus a combining dot, which would break the slug.
    .replace(/[ƏIİ]/g, (char) => (char === "Ə" ? "e" : "i"))
    .toLowerCase()
    .replace(/[əışçöüğİ]/g, (char) => CHAR_MAP[char] || char)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

module.exports = { slugify };
