/**
 * The Pigeon chat widget embed script (C-6). A customer installs it with the
 * snippet the Connectors page shows:
 *
 *   <script src="https://<pigeon-host>/widget.js" data-key="<widget key>" async></script>
 *
 * It injects the prototype's 56 px launcher button and opens /widget — the
 * authorized chat page — in an iframe beside it. No dependencies, no build
 * step; it must run on any host page. The iframe document request carries
 * this page's URL as Referer, which is the origin /widget allow-lists
 * against (C-10).
 */
(function () {
  'use strict';

  var WIDGET_PATH = '/widget';
  // Above everything a host page can raise; the launcher must never hide.
  var Z_INDEX = 2147483000;

  function currentScript() {
    // With `async`, document.currentScript is set while this file runs.
    var script = document.currentScript;
    if (!script) {
      // Fallback for a host that re-executes the file dynamically.
      script = document.querySelector('script[src$="/widget.js"]');
    }
    return script;
  }

  /** The iframe's src: /widget on the same origin the script came from. */
  function widgetUrl(origin, key) {
    return origin + WIDGET_PATH + '?key=' + encodeURIComponent(key);
  }

  /** The launcher button, styled from customer.html#chat-widget-launcher. */
  function buildLauncher(origin, key) {
    var button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', 'Chat with us');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('data-pigeon-widget', 'launcher');
    button.style.cssText =
      'position:fixed;right:16px;bottom:16px;width:56px;height:56px;' +
      'border-radius:50%;border:0;background:var(--pg-widget-ink,#1a1a1e);' +
      'color:#fff;font:inherit;cursor:pointer;z-index:' +
      Z_INDEX +
      ';' +
      'box-shadow:0 4px 16px rgba(0,0,0,.2);display:flex;' +
      'align-items:center;justify-content:center;padding:0;';
    button.innerHTML =
      '<svg viewBox="0 0 40 40" width="32" height="32" aria-hidden="true">' +
      '<circle cx="18" cy="20" r="14" fill="#F2F3EF"></circle>' +
      '<path d="M30 16 L39 20 L30 24 Z" fill="#F2F3EF"></path>' +
      '<circle cx="21" cy="17" r="4.5" fill="#F28C28"></circle>' +
      '<circle cx="21" cy="17" r="2" fill="#15171C"></circle></svg>';

    var frame = null;
    var open = false;

    function setOpen(next) {
      open = next;
      button.setAttribute('aria-expanded', String(next));
      // The launcher's own icon is the open state's close control; the chat
      // header also has one. Hidden while the chat is open, per the
      // prototype's phone state.
      button.style.display = next ? 'none' : 'flex';
      if (next && !frame) {
        frame = document.createElement('iframe');
        frame.title = 'Chat with us';
        frame.setAttribute('data-pigeon-widget', 'chat');
        frame.src = widgetUrl(origin, key);
        frame.style.cssText =
          'position:fixed;right:16px;bottom:16px;width:400px;height:640px;' +
          'max-width:calc(100vw - 32px);max-height:calc(100dvh - 32px);' +
          'border:0;background:transparent;z-index:' +
          Z_INDEX +
          ';' +
          'color-scheme:normal;';
        document.body.appendChild(frame);
      }
      if (frame) {
        frame.style.display = next ? 'block' : 'none';
      }
    }

    // The chat page's Close button posts "pigeon-widget:close" to the host;
    // the launcher returns for it.
    window.addEventListener('message', function (event) {
      if (event.origin !== origin) return;
      if (event.data === 'pigeon-widget:close') setOpen(false);
    });

    button.addEventListener('click', function () {
      setOpen(!open);
    });
    return button;
  }

  var script = currentScript();
  if (!script) return;
  var origin = new URL(script.src, window.location.href).origin;
  var key = script.getAttribute('data-key') || '';
  if (document.querySelector('[data-pigeon-widget="launcher"]')) return;

  function mount() {
    document.body.appendChild(buildLauncher(origin, key));
  }
  if (document.body) {
    mount();
  } else {
    document.addEventListener('DOMContentLoaded', mount);
  }
})();
