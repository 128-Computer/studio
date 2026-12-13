'use client'
// The studio's keyboard shortcuts as tables for the guide, from the same
// list the in-app Shortcuts sheet uses, so the two never disagree.
import {SHORTCUTS} from '../studio/shortcutList'

export default function GuideShortcuts() {
  return <div className="guideKeys">
    {SHORTCUTS.map(([group, keys]) => <section key={group}>
      <h3>{group}</h3>
      <table>
        <tbody>{keys.map(([k, v]) => <tr key={k}>
          <th scope="row">{k.split(' ').map(x => <kbd key={x}>{x}</kbd>)}</th>
          <td>{v}</td>
        </tr>)}</tbody>
      </table>
    </section>)}
  </div>
}
