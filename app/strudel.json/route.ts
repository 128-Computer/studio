import {strudelDocs} from '../../lib/server/strudelDocs'

export const dynamic = 'force-static'
export async function GET() {
  const {methods} = await strudelDocs()
  return Response.json(Object.fromEntries(Object.entries(methods).map(([name, {description}]) =>
    [name, description.length > 170 ? description.slice(0, 167) + '…' : description])))
}
