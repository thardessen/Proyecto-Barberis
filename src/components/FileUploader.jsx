import { useState, useRef } from 'react';

export function FileUploader({ label, accept, onFileSelect, icon }) {
    const [fileName, setFileName] = useState(null);
    const fileInputRef = useRef(null);

    const handleFileChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            setFileName(file.name);
            onFileSelect(file);
        }
    };

    return (
        <div className="file-uploader" onClick={() => fileInputRef.current.click()}>
            <input
                type="file"
                ref={fileInputRef}
                accept={accept}
                onChange={handleFileChange}
                style={{ display: 'none' }}
            />
            <div className="uploader-content">
                <span className="icon">{icon || '📂'}</span>
                <div className="text-info">
                    <strong>{label}</strong>
                    <p>{fileName || 'Haz clic o arrastra un archivo aquí'}</p>
                </div>
            </div>
        </div>
    );
}
