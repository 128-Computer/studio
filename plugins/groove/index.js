export default function setup({register, strudel}) {
  register('humanize', (amount, pat) => pat.late(strudel.rand.range(0, amount / 32).segment(16)))
  register('shuffle', (amount, pat) => pat.swingBy(amount / 3, 4))
}
