// The iframe for a song's embed, shared by the oEmbed route and Copy embed code.
export const embedHeight = (trackCount: number) => 138 + Math.min(trackCount, 14) * 22

const attr = (s: string) => String(s).replace(/[&"<]/g, c => ({'&': '&amp;', '"': '&quot;', '<': '&lt;'})[c])

export const embedHtml = ({origin, slug, title, tracks}: {origin: string, slug: string, title: string, tracks: number}) =>
  embedForUrl(origin + '/embed/' + slug, title, tracks)

export const embedForUrl = (url: string, title: string, tracks: number) => {
  const h = embedHeight(tracks)
  return `<iframe src="${attr(url)}" width="100%" height="${h}" style="border:0;border-radius:14px;max-width:640px" allow="autoplay" loading="lazy" title="${attr(title)} on 128.computer"></iframe>`
}
