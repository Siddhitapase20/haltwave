// Speaks the alert in the control room. Uses the voices already on the computer, so no internet service is needed.
import { useEffect, useRef, useState } from 'react';

const TEXT = {
  en: ['Warning. A vehicle has stopped on the highway. Please slow down.', 'The road is clear.'],
  hi: ['सावधान। आगे हाईवे पर गाड़ी रुकी है। कृपया धीरे चलें।', 'रास्ता साफ़ है।'],
};
const supported = 'speechSynthesis' in window;

export default function Voice({ hazard }) {
  const [lang, setLang] = useState('off');
  const [missing, setMissing] = useState(false);
  const before = useRef(hazard);

  const speak = (language, line) => {
    if (!supported || language === 'off') return;
    const voice = speechSynthesis.getVoices().find(v => v.lang.toLowerCase().startsWith(language));
    const noHindi = language === 'hi' && !voice;
    setMissing(noHindi);
    const words = new SpeechSynthesisUtterance(TEXT[noHindi ? 'en' : language][line]);
    if (voice) words.voice = voice;
    words.lang = noHindi || language === 'en' ? 'en-IN' : 'hi-IN';
    speechSynthesis.cancel();
    speechSynthesis.speak(words);
  };

  useEffect(() => {
    if (hazard !== before.current) speak(lang, hazard ? 0 : 1);
    before.current = hazard;
  }, [hazard]);

  if (!supported) return null;
  return (
    <div>
      <div className="row">
        <label className="check">Voice alert
          <select value={lang} onChange={e => { setLang(e.target.value); speak(e.target.value, 0); }}>
            <option value="off">Off</option><option value="en">English</option><option value="hi">हिन्दी</option>
          </select>
        </label>
      </div>
      {missing && <p className="small">This computer has no Hindi voice, so English is used. Microsoft Edge usually has one.</p>}
    </div>
  );
}
