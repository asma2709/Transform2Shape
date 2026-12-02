import { useState } from 'react';
import { MessageSquare, Send, CheckCircle2, AlertCircle, Star } from 'lucide-react';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function FeedbackForm({ onNotify }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedMessage = message.trim();

    if (!trimmedName) {
      setError('Please enter your name or team name.');
      return;
    }

    if (trimmedEmail && !EMAIL_REGEX.test(trimmedEmail)) {
      setError('Please enter a valid email address or leave it blank.');
      return;
    }

    if (trimmedMessage.length < 10) {
      setError('Please provide at least 10 characters of feedback.');
      return;
    }

    setError('');
    setSubmitted(true);
    setName('');
    setEmail('');
    setRating(5);
    setMessage('');

    if (onNotify) {
      onNotify('success', 'Thank you! Your feedback has been recorded.');
    }
  };

  return (
    <section
      id="feedback"
      className="rounded-2xl border border-slate-800/90 bg-[#0D1322]/90 p-6 shadow-xl sm:p-8"
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">
            <MessageSquare className="h-3.5 w-3.5" />
            MVP Feedback
          </div>
          <h2 className="mt-3 text-xl font-semibold text-white">
            Help Us Improve Transform2Shape
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Share quick feedback on reconstruction quality, 3D viewer controls, or export workflow
            for our ISAII INNOVEX &apos;26 submission.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 lg:col-span-7" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="feedback-name" className="mb-1.5 block text-xs font-medium text-slate-300">
                Name <span className="text-rose-400">*</span>
              </label>
              <input
                id="feedback-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (submitted) setSubmitted(false);
                }}
                placeholder="Alex / Team Name"
                className="w-full rounded-xl border border-slate-700/80 bg-slate-900/70 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none transition-colors focus:border-cyan-500"
              />
            </div>

            <div>
              <label htmlFor="feedback-email" className="mb-1.5 block text-xs font-medium text-slate-300">
                Email <span className="text-slate-500">(optional)</span>
              </label>
              <input
                id="feedback-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (submitted) setSubmitted(false);
                }}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-slate-700/80 bg-slate-900/70 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none transition-colors focus:border-cyan-500"
              />
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-300">Experience Rating</span>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRating(value)}
                  aria-label={`Rate ${value} out of 5`}
                  className="rounded-lg p-1.5 transition-transform hover:scale-110"
                >
                  <Star
                    className={`h-5 w-5 ${
                      value <= rating ? 'fill-cyan-400 text-cyan-400' : 'text-slate-600'
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 text-xs text-slate-400">{rating} / 5</span>
            </div>
          </div>

          <div>
            <label htmlFor="feedback-message" className="mb-1.5 block text-xs font-medium text-slate-300">
              Feedback <span className="text-rose-400">*</span>
            </label>
            <textarea
              id="feedback-message"
              rows={3}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                if (submitted) setSubmitted(false);
              }}
              placeholder="Tell us what worked well or what we should improve..."
              className="w-full rounded-xl border border-slate-700/80 bg-slate-900/70 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none transition-colors focus:border-cyan-500"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {submitted && !error && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>Feedback submitted. Thank you for testing Transform2Shape!</span>
            </div>
          )}

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-500/20 transition-all hover:from-cyan-400 hover:to-blue-500"
          >
            <Send className="h-4 w-4" />
            Submit Feedback
          </button>
        </form>
      </div>
    </section>
  );
}
