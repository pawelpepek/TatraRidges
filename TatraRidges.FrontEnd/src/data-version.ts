// The version of a data file's text, used by the development build only: the page remembers
// the versions of the files it loaded (store/app-data.ts) and the dev server refuses a save
// when a file changed on disk since then (data-files.ts), e.g. after tools/elevation, which
// would otherwise be overwritten with the page's older data. Shared by the browser and the
// dev server, so no crypto: cyrb53 over the text with LF line ends, plus its length.
export const dataVersion = (text: string) => {
	const s = text.replace(/\r\n/g, "\n")
	let h1 = 0xdeadbeef
	let h2 = 0x41c6ce57
	for (let i = 0; i < s.length; i++) {
		const ch = s.charCodeAt(i)
		h1 = Math.imul(h1 ^ ch, 2654435761)
		h2 = Math.imul(h2 ^ ch, 1597334677)
	}
	h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
	h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
	return `${s.length}-${(h2 >>> 0).toString(16)}${(h1 >>> 0).toString(16)}`
}

export type DataFileName = "tatraData" | "ridgeGeometry"
export type DataVersions = Partial<Record<DataFileName, string>>
