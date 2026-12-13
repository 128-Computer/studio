import {strudelDocs} from '../../lib/server/strudelDocs'
import {discovery} from '../../lib/strudelReference'

export const dynamic = 'force-static'
export async function GET() {
  return Response.json({...discovery, ...await strudelDocs(),
    scope: 'Installed package documentation. In 128 Computer use await oneTwentyEight.ready() then oneTwentyEight.methods() for available calls and plugins.'})
}
