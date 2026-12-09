// Synthetic editorial modelled on the HTML Codeforces' blogEntry.view API returns
// (problem header links, "Hint N" / "Solution" / "Code" spoilers, <pre><code> blocks, LaTeX).
const editorialHtml = `<div class="ttypography"><p>Thanks for participating!</p>
<div class="spoiler"><b class="spoiler-title">Rating predictions</b><div class="spoiler-content"><table><tr><td>A</td><td>800</td></tr></table></div></div>
<p><a href="/contest/9001/problem/A" title="Test Round">9001A - Balanced Lights</a></p>
<div class="spoiler"><b class="spoiler-title">Hint 1</b><div class="spoiler-content"><p>What happens to the parity of the number of lit lamps after one operation?</p></div></div>
<div class="spoiler"><b class="spoiler-title">Hint 2</b><div class="spoiler-content"><p>Count lit lamps with a prefix sum and compare both halves.</p></div></div>
<div class="spoiler"><b class="spoiler-title">Solution</b><div class="spoiler-content"><p>Every operation toggles exactly two lamps, so the parity of $$$k$$$ never changes. If $$$k$$$ is odd the answer is NO. Otherwise we can always pair lamps from left to right, which gives an answer in $$$O(n)$$$ per test case.</p></div></div>
<div class="spoiler"><b class="spoiler-title">Code (C++)</b><div class="spoiler-content"><pre><code>#include &lt;bits/stdc++.h&gt;
using namespace std;
int main() { int n; cin &gt;&gt; n; cout &lt;&lt; n; }
</code></pre></div></div>
<div class="spoiler"><b class="spoiler-title">Rate the problem!</b><div class="spoiler-content"><p>Good / Bad</p></div></div>
<h3><a href="/contest/9001/problem/B" title="Test Round">9001B - Tree Paths</a></h3>
<p>Root the tree at vertex $$$1$$$ and observe that every path is determined by its two endpoints and their lowest common ancestor. We count contributions of each edge independently.</p>
<pre><code>def solve(): pass</code></pre>
<h3><a href="/contest/9001/problem/C" title="Test Round">9001C - Code Only</a></h3>
<div class="spoiler"><b class="spoiler-title">Tutorial</b><div class="spoiler-content"><div class="problemTutorial" problemcode="9001C">Tutorial is loading...</div></div></div>
<div class="spoiler"><b class="spoiler-title">Solution</b><div class="spoiler-content"><pre><code>int main(){}</code></pre></div></div>
</div>`;

module.exports = { editorialHtml };
