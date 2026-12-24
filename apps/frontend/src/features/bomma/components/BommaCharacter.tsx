import { useState, useRef } from 'react';
import { getBommaAssetUrl, BOMMA_ASSETS } from '../assets/index';
import './BommaCharacter.css';

/**
 * Modular animated Bomma character renderer.
 * Designed so static WebP rendering can later be swapped for sprites or a 3D renderer
 * without changing any parent component contracts.
 */
export default function BommaCharacter({
    emotion = 'neutral',
    activity = 'idle',
    size = 'md',
    animationsEnabled = true,
    isHovered = false,
    onClick,
    className = '',
    alt = 'Bomma learning companion',
}: { emotion?: string; activity?: string; size?: string; animationsEnabled?: boolean;
    isHovered?: boolean; onClick?: () => void; className?: string; alt?: string }) {
    const [failedSrc, setFailedSrc] = useState<string | null>(null);
    const [look, setLook] = useState({ x: 0, y: 0, tilt: 0 });
    const containerRef = useRef<HTMLDivElement>(null);

    const preferredSrc = getBommaAssetUrl(emotion);
    const src = failedSrc === preferredSrc ? BOMMA_ASSETS.neutral : preferredSrc;

    const animClass = animationsEnabled
        ? `bomma-char--anim-on bomma-char--emotion-${emotion} bomma-char--activity-${activity}`
        : 'bomma-char--anim-off';

    const handleMouseMove = (e: React.MouseEvent) => {
        if (!animationsEnabled || !containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1; // -1 .. 1
        const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
        setLook({
            x: Math.max(-1, Math.min(1, nx)) * 3.5,
            y: Math.max(-1, Math.min(1, ny)) * 2.5,
            tilt: Math.max(-1, Math.min(1, nx)) * 2.5,
        });
    };

    const handleMouseLeave = () => {
        if (look.x !== 0 || look.y !== 0 || look.tilt !== 0) {
            setLook({ x: 0, y: 0, tilt: 0 });
        }
    };

    return (
        <div
            ref={containerRef}
            className={`bomma-char bomma-char--${size} ${animClass} ${isHovered ? 'is-hovered' : ''} ${onClick ? 'is-interactive' : ''} ${className}`.trim()}
            data-emotion={emotion}
            data-activity={activity}
            style={{
                '--bomma-look-x': `${look.x.toFixed(2)}px`,
                '--bomma-look-y': `${look.y.toFixed(2)}px`,
                '--bomma-tilt': `${look.tilt.toFixed(2)}deg`,
            } as React.CSSProperties}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            onClick={onClick}
        >
            {activity === 'thinking' && (
                <span className="bomma-char__thinking-ring" aria-hidden="true" />
            )}
            <img
                src={src}
                alt={alt}
                className="bomma-char__img"
                draggable={false}
                decoding="async"
                onError={() => setFailedSrc(preferredSrc)}
            />
            <span className="bomma-char__shadow" aria-hidden="true" />
        </div>
    );
}
