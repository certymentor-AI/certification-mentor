import { CONTEXTUAL_QUICK_ACTIONS } from '../config/personality';

export default function BommaQuickActions({ pageType = 'dashboard', disabled = false, onSelectAction }: {
    pageType?: string; disabled?: boolean; onSelectAction: (action: import('../types').BommaAction) => void;
}) {
    const actions = CONTEXTUAL_QUICK_ACTIONS[pageType as keyof typeof CONTEXTUAL_QUICK_ACTIONS] || CONTEXTUAL_QUICK_ACTIONS.dashboard;

    return (
        <div className="bomma-quick-actions" role="group" aria-label="Suggested learning actions">
            {actions.map((action) => (
                <button
                    key={action.id}
                    type="button"
                    className="bomma-chip"
                    disabled={disabled}
                    onClick={() => onSelectAction(action)}
                >
                    {action.label}
                </button>
            ))}
        </div>
    );
}
