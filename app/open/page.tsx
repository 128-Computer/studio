// The shared-link functions serve this shell on both studio origins. Avoid
// fetching the home grid's artwork behind the opening screen.
export {homeMeta as metadata} from '../../lib/site'
import Studio from '../../components/studio/Studio'
import {listSongs} from '../../lib/server/library'

export default async function OpenSong() {
  return <Studio songs={await listSongs()} initialOpening/>
}
