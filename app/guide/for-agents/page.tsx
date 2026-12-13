import Markdown from '../../../components/docs/Markdown'
import {agentGuide} from '../../../lib/server/agentDocs'
import {GuidePage, guideMeta} from '../parts'
import '../guide.css'

export const metadata = guideMeta('for-agents')

export default async function Page() {
  const forAgents = await agentGuide()
  return <GuidePage slug="for-agents">
    <article className="aboutBody guideAgentsBody">
      <p className="lede">The song file contract. Also as plain text: <a href="/llms.txt">llms.txt</a> is the index and <a href="/llms-full.txt">llms-full.txt</a> has everything.</p>
      <Markdown text={forAgents}/>
    </article>
  </GuidePage>
}
