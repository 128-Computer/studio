import Markdown from '../../../components/docs/Markdown'
import {agentGuide} from '../../../lib/server/agentDocs'
import {GuidePage, guideMeta} from '../parts'
import '../guide.css'

export const metadata = guideMeta('for-agents')

export default async function Page() {
  const forAgents = await agentGuide()
  return <GuidePage slug="for-agents">
    <article className="aboutBody guideAgentsBody">
      <p className="lede">Making your first song? <a href="/guide/agent">Set up your agent</a> and give it <a href="/SKILL.md">SKILL.md</a>. Use <a href="/llms.txt">llms.txt</a> for the catalog and <a href="/llms-full.txt">llms-full.txt</a> for the full technical reference.</p>
      <Markdown text={forAgents}/>
    </article>
  </GuidePage>
}
