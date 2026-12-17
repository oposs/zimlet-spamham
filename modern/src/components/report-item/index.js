import { createElement } from 'preact';
import { useCallback } from 'preact/hooks';
import { ActionMenuItem } from '@zimbra-client/components';
import ReportDialog from '../report-dialog';
import style from './style.less';

const core = require('../../../../core/zsr-core.js');
const { createRunner } = require('../../lib/run.js');
const { zimletActions } = require('../../lib/redux.js');

const MODAL_ID = 'zhrReport';

// Shield with an exclamation mark, drawn like the client's own menu icons
// (24px grid, 1.5px stroke, round caps, currentColor). ActionMenuItem gets
// it as a component: Modern UI 5.0 renders the icon with
// createElement(icon), and an element there drops the menu entry.
function ReportIcon() {
	return (
		<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"
			fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"
			stroke-linejoin="round" aria-hidden="true" class={style.icon}>
			<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
			<path d="M12 8v4" />
			<path d="M12 16h.01" />
		</svg>
	);
}

// The "More" menu item; context is the zimlet context.
export default function createReportItem(context) {
	const runner = createRunner({
		context,
		core,
		fetchFn: (url, opts) => fetch(url, opts)
	});

	function dispatch(action) {
		if (context.store && action) {
			context.store.dispatch(action);
		}
	}

	function notify(message, failure) {
		const n = zimletActions(context).notifications;
		if (n) {
			const p = { message: String(message) };
			if (failure) {
				p.failure = true;
			}
			dispatch(n.notify(p));
		}
	}

	function modal(component) {
		const z = zimletActions(context).zimlets;
		if (z) {
			dispatch(component ? z.addModal({ id: MODAL_ID, modal: component }) :
				z.addModal({ id: MODAL_ID }));
		}
	}

	function open(props) {
		runner.prepare(props).then((p) => {
			if (!p.entries) {
				notify(p.message, p.failure);
				return;
			}
			const close = () => modal(null);
			const send = (content) => {
				close();
				runner.send(p.entries, content).then((st) => notify(st.message, st.failure));
			};
			modal(<ReportDialog model={p.model} onSend={send} onClose={close} />);
		});
	}

	return function ReportItem(props) {
		const onClick = useCallback(() => open(props), [props]);
		return (
			<ActionMenuItem onClick={onClick} icon={ReportIcon}>
				<span class={style.label}>{runner.strings().button}</span>
			</ActionMenuItem>
		);
	};
}
