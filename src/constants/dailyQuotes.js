export const DAILY_QUOTES = [
  'Practice makes man perfect',
  'Small daily improvements lead to big results',
  'Consistency is the key to success',
  'Learning never exhausts the mind',
  "Discipline beats talent when talent doesn't work hard",
  'Every page turned is a step forward',
  'Curiosity opens doors that effort walks through',
  'Progress grows one lesson at a time',
  'Ask questions; discover possibilities',
  'Small steps build strong foundations',
  'Read, reflect, rise',
  'Effort turns practice into confidence',
  'Today’s lesson is tomorrow’s strength',
  'Stay curious, keep growing',
  'Great goals begin with a first step',
  'Patience gives learning room to bloom',
  'Focus your mind; trust your effort',
  'Every mistake can teach a better way',
  'Make today count, one task at a time',
  'Knowledge grows when shared',
  'Be brave enough to begin',
  'Good habits make hard things easier',
  'Keep showing up for your future',
  'Learning is a journey, not a race',
  'Try again; you are getting closer',
  'Bright ideas begin with curiosity',
  'Let effort lead and progress follow',
  'Build your future with what you learn',
  'One focused hour can change your day',
  'Your potential grows with practice',
  'Listen, learn, and lead with kindness',
  'Set a goal, then take the next step',
  'Education turns questions into possibilities',
  'Believe in your ability to improve',
  'Strong minds stay open to learning',
  'Every day is a fresh chance to learn',
  'Read widely, think deeply, act kindly',
  'No effort toward learning is ever wasted',
  'Keep learning; keep becoming',
]

export function getDailyQuote(date = new Date()) {
  const startOfYear = Date.UTC(date.getFullYear(), 0, 1)
  const currentDay = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  const dayOfYearIndex = Math.floor((currentDay - startOfYear) / 86_400_000)
  return DAILY_QUOTES[dayOfYearIndex % DAILY_QUOTES.length]
}
