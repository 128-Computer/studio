// The iframe for a song's embed, shared by the oEmbed route and Copy embed code.
export const embedHeight = (trackCount: number) => 138 + Math.min(trackCount, 14) * 22

export const embedHtml = ({origin, slug, title, tracks}: {origin: string, slug: string, title: string, tracks: number}) => {
  const h = embedHeight(tracks)
  return `<iframe src="${origin}/embed/${slug}" width="100%" height="${h}" style="border:0;border-radius:14px;max-width:640px" allow="autoplay" loading="lazy" title="${String(title).replace(/[&"<]/g, c => ({'&': '&amp;', '"': '&quot;', '<': '&lt;'})[c])} on 128.computer"></iframe>`
}
