// SPDX-License-Identifier: AGPL-3.0-or-later
// Cover styles and colour pairs, for agents writing a song's // @cover line.
import {PAIRS} from '../../lib/brand'

export const dynamic = 'force-static'

const CTX = import.meta.webpackContext('../../covers', {recursive: true, regExp: /^\.\/[a-z0-9-]+\/cover\.json$/})

export function GET() {
  const styles = CTX.keys().map(k => {
    const c = CTX(k)
    return {id: c.id, name: c.name, description: c.description, params: c.params}
  })
  return Response.json({grammar: '// @cover <style> [colours] {params}', example: '// @cover orbit lilac {rings: 6}', default: 'score', styles, colours: PAIRS})
}
