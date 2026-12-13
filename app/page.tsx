export {homeMeta as metadata} from '../lib/site'
import Studio from '../components/studio/Studio'
import {listSongs} from '../lib/server/library'

// The start screen: the library, nothing loaded until you pick a song.
export default async function Home() {
  return <Studio songs={await listSongs()}/>
}
