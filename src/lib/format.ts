const MEGABYTE = 1024 ** 2;
const GIGABYTE = 1024 ** 3;

/**
 * "17,1 GB", "822 MB". Sizes are shown the way Windows Explorer rounds them. `unitOf` picks the
 * unit from another amount, so a value counting up to 99 GB reads in GB from the first frame.
 */
export function formatBytes(bytes: number, unitOf: number = bytes): string {
  if (unitOf >= GIGABYTE) {
    return `${(bytes / GIGABYTE).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} GB`;
  }
  if (unitOf >= MEGABYTE) {
    return `${Math.round(bytes / MEGABYTE).toLocaleString("pt-BR")} MB`;
  }
  return bytes > 0 ? "menos de 1 MB" : "0 MB";
}

/** "1 item", "12 itens". */
export function formatCount(count: number, singular: string, plural: string): string {
  return `${count.toLocaleString("pt-BR")} ${count === 1 ? singular : plural}`;
}

/** "Discord", "Discord e Steam", "Discord, Steam e Spotify". */
export function formatList(names: string[]): string {
  return new Intl.ListFormat("pt-BR", { style: "long", type: "conjunction" }).format(names);
}
