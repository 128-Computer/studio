import {strudelDocs} from '../../lib/server/strudelDocs'
import {discovery} from '../../lib/strudelReference'

export const dynamic = 'force-static'
export async function GET() {
  return Response.json({...discovery, ...await strudelDocs(),
    scope: 'Installed package documentation. In Studio use await studio.ready() then studio.methods() for available calls and plugins.'})
}
