import { html, render } from '../ui.js';
import { session } from '../api.js';
import * as stage from '../stage.js';

export default function privacy(page) {
  stage.show(stage.current, 'page');
  render(page, html`<section class="masthead"><h1>Privacy</h1><p class="lead">What the game remembers about you.</p></section>
    <section class="band prose">
      ${session.online ? '' : html`<h2>This copy</h2><p>This copy runs without a server. Your runs, achievements and portrait stay in this browser, and clearing its data deletes them.</p>`}
      <h2>Playing as a guest</h2><p>Each run is stored with the scenario, the ending, the number of choices and the time. There is no name or address on it.</p>
      <h2>Playing with a profile</h2><p>The game stores your survivor name, your email address, your portrait, your achievements and your runs. Your password is stored only as a hash. Your name, portrait, achievements and results are public. Your email address is visible to you and to the admins.</p>
      <h2>Cookies and browser storage</h2><p>Signing in sets one cookie that keeps you signed in. Your browser also remembers your sound setting and the last scenario you looked at. There is no tracking and no advertising.</p>
      <h2>Protection against abuse</h2><p>To stop password guessing, the server counts requests for each address for up to an hour. It keeps a hash of the address, not the address itself.</p>
      ${session.state.googleClientId ? html`<h2>Signing in with Google</h2><p>When you open the sign-in window, a script from Google is loaded and Google learns your address. If you use it, Google passes your email address and first name to the game.</p>` : ''}
      <h2>Deleting everything</h2><p>You can delete your account in your profile at any time. Your runs then stay in the statistics without a link to you. For anything else, write to <a href="mailto:admin@everythingabout.space">admin@everythingabout.space</a>.</p>
    </section>`);
  return null;
}
