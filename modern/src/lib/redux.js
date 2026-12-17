// The client's Redux actions for zimlets (zimlets.addModal,
// notifications.notify). Modern UI 5.0 (Zimbra 10.1.23) keeps zimletRedux
// on context.store only; the 4.x client of earlier 10.1 releases has it on
// the context.
function zimletActions(context) {
	const store = context && context.store;
	const redux = (store && store.zimletRedux) || (context && context.zimletRedux);
	return (redux && redux.actions) || {};
}

module.exports = { zimletActions };
