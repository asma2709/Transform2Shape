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
      className="rounded-2xl border border-[#604638]/15 bg-[#FFFDF9]/95 p-6 shadow-xl sm:p-8"
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#C49A78]/40 bg-[#C49A78]/15 px-3 py-1 text-xs font-medium text-[#604638]">
            <MessageSquare className="h-3.5 w-3.5" />
            MVP Feedback
          </div>
          <h2 className="mt-3 text-xl font-semibold text-[#2C1E17]">
            Help Us Improve Transform2Shape
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#6E5649]">
            Share quick feedback on reconstruction quality, 3D viewer controls, or export workflow
            for our ISAII INNOVEX &apos;26 submission.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 lg:col-span-7" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="feedback-name" className="mb-1.5 block text-xs font-medium text-[#4A362B]">
                Name <span className="text-[#9E3A33]">*</span>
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
                className="w-full rounded-xl border border-[#604638]/20 bg-[#FAF4EC]/80 px-3.5 py-2.5 text-sm text-[#2C1E17] placeholder-slate-500 outline-none transition-colors focus:border-[#604638]"
              />
            </div>

            <div>
              <label htmlFor="feedback-email" className="mb-1.5 block text-xs font-medium text-[#4A362B]">
                Email <span className="text-[#8C7466]">(optional)</span>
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
                className="w-full rounded-xl border border-[#604638]/20 bg-[#FAF4EC]/80 px-3.5 py-2.5 text-sm text-[#2C1E17] placeholder-slate-500 outline-none transition-colors focus:border-[#604638]"
              />
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-[#4A362B]">Experience Rating</span>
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
                      value <= rating ? 'fill-cyan-400 text-[#604638]' : 'text-[#8C7466]'
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 text-xs text-[#6E5649]">{rating} / 5</span>
            </div>
          </div>

          <div>
            <label htmlFor="feedback-message" className="mb-1.5 block text-xs font-medium text-[#4A362B]">
              Feedback <span className="text-[#9E3A33]">*</span>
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
              className="w-full rounded-xl border border-[#604638]/20 bg-[#FAF4EC]/80 px-3.5 py-2.5 text-sm text-[#2C1E17] placeholder-slate-500 outline-none transition-colors focus:border-[#604638]"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-[#9E3A33]/30 bg-[#FDF0EE] px-3.5 py-2.5 text-xs text-[#9E3A33]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9E3A33]" />
              <span>{error}</span>
            </div>
          )}

          {submitted && !error && (
            <div className="flex items-center gap-2 rounded-xl border border-[#2F6B4F]/30 bg-[#EDF5F0] px-3.5 py-2.5 text-xs text-[#2F6B4F]">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2F6B4F]" />
              <span>Feedback submitted. Thank you for testing Transform2Shape!</span>
            </div>
          )}

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#604638] to-[#7A5947] px-5 py-2.5 text-sm font-semibold text-[#FFFDF9] shadow-lg shadow-[#604638]/15 transition-all hover:from-[#4D372B] hover:to-[#604638]"
          >
            <Send className="h-4 w-4" />
            Submit Feedback
          </button>
        </form>
      </div>
    </section>
  );
}
