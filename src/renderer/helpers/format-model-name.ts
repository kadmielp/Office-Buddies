// Readable label for a GGUF file name; any other model name is returned as is.
export function formatModelName(name: string): string {
  if (!/\.gguf$/i.test(name)) {
    return name;
  }

  const label = name
    .slice(0, -5)
    .replace(/[-._](?:I?Q\d+(?:_[A-Z0-9]+)*|B?F(?:16|32))$/i, "")
    // "org_" is dropped only if org has a hyphen and no digits, and is the sole "_".
    .replace(/^[a-z]+(?:-[a-z]+)+_(?=[^_]+$)/i, "")
    .replace(/[-_]+/g, " ")
    .trim();

  return label || name;
}
