// SPDX-License-Identifier: AGPL-3.0-or-later
import {SITE_URL} from '../../lib/site'

export const dynamic = 'force-static'

export function GET() {
  return new Response(`# 128.computer welcomes crawlers and agents.
# Agents: start at ${SITE_URL}/SKILL.md (catalog: ${SITE_URL}/llms.txt, reference: ${SITE_URL}/llms-full.txt)

User-Agent: *
Allow: /
Disallow: /render
Disallow: /my/
Disallow: /local/
Disallow: /folder/
Disallow: /gh/
Disallow: /gist/
Disallow: /admin

Sitemap: ${SITE_URL}/sitemap.xml
`, {headers: {'content-type': 'text/plain; charset=utf-8'}})
}
