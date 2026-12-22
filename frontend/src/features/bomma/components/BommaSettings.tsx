import type { BommaPreferences } from '../types';
export default function BommaSettings({
    preferences,
    onUpdatePreferences,
    onClearHistory,
    onBack,
}: { preferences: BommaPreferences; onUpdatePreferences: (patch: Partial<BommaPreferences>) => void;
    onClearHistory: () => void; onBack: () => void }) {
    return (
        <div className="bomma-settings" role="region" aria-label="Bomma preferences">
            <div className="bomma-settings__header">
                <h3>Companion Preferences</h3>
                <button type="button" className="bomma-icon-btn" onClick={onBack} aria-label="Back to conversation">
                    <i className="fa-solid fa-arrow-left" aria-hidden="true"></i>
                </button>
            </div>

            <div className="bomma-settings__list">
                <label className="bomma-toggle">
                    <span>
                        <strong>Proactive check-ins</strong>
                        <small>Occasional study tips and milestone cheers</small>
                    </span>
                    <input
                        type="checkbox"
                        checked={preferences.proactiveEnabled}
                        onChange={(e) => onUpdatePreferences({ proactiveEnabled: e.target.checked })}
                    />
                </label>

                <label className="bomma-toggle">
                    <span>
                        <strong>Character animations</strong>
                        <small>Subtle breathing and emotional reactions</small>
                    </span>
                    <input
                        type="checkbox"
                        checked={preferences.animationsEnabled}
                        onChange={(e) => onUpdatePreferences({ animationsEnabled: e.target.checked })}
                    />
                </label>

                <label className="bomma-toggle">
                    <span>
                        <strong>Sound effects</strong>
                        <small>Gentle companion chimes (off by default)</small>
                    </span>
                    <input
                        type="checkbox"
                        checked={preferences.soundEnabled}
                        onChange={(e) => onUpdatePreferences({ soundEnabled: e.target.checked })}
                    />
                </label>
            </div>

            <div className="bomma-settings__actions">
                <button
                    type="button"
                    className="bomma-settings__btn"
                    onClick={() => {
                        onClearHistory();
                        onBack();
                    }}
                >
                    Clear conversation history
                </button>

                <button
                    type="button"
                    className="bomma-settings__btn bomma-settings__btn--subtle"
                    onClick={() => onUpdatePreferences({ hidden: true })}
                >
                    Hide Bomma for now
                </button>
                <p className="bomma-settings__hint">
                    You can bring Bomma back anytime from the top navigation bar.
                </p>
            </div>
        </div>
    );
}
