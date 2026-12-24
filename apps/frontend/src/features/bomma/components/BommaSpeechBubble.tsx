import './BommaSpeechBubble.css';

export default function BommaSpeechBubble({ bubble, onClick, onDismiss }: {
    bubble: import('../types').Bubble | null; onClick: () => void; onDismiss: () => void;
}) {
    if (!bubble?.text) return null;

    return (
        <div className="bomma-bubble" role="status" aria-live="polite">
            <button
                type="button"
                className="bomma-bubble__body"
                onClick={onClick}
            >
                {bubble.text}
            </button>
            <button
                type="button"
                className="bomma-bubble__close"
                aria-label="Dismiss message"
                onClick={(e) => {
                    e.stopPropagation();
                    onDismiss();
                }}
            >
                ×
            </button>
        </div>
    );
}
