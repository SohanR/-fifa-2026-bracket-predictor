# FIFA 2026 Bracket Predictor

A FIFA World Cup 2026 knockout bracket predictor and live tournament tracker built with React, TypeScript, Zustand, and Tailwind CSS.

The app combines live tournament data from the open World Cup 2026 API with an interactive prediction experience. Users can inspect the current tournament state, view the next match in their local timezone, track live/final scores, and build a custom knockout path from the Round of 32 through the Final.

## Live Demo

GitHub Pages deployment:

https://sohanr.github.io/-fifa-2026-bracket-predictor/

## Features

- Live tournament data fetched from `https://worldcup26.ir/get/*`
- 48-team master pool with flags, team names, and qualification status
- Round of 32 bracket initialized from API-qualified teams
- Two-sided knockout layout:
  `8 -> 4 -> 2 -> 1 <- 2 <- 4 <- 8`
- Click or drag-and-drop teams into Round of 32 prediction slots
- Winner selection with automatic advancement to the next mapped bracket slot
- Cascading reset when an upstream prediction changes
- Live/upcoming match banner
- Venue-local kickoff conversion to the user's local timezone
- Live/final score display when API score data is available
- Eliminated teams visually muted in the team pool
- Reset action to restore the API baseline bracket

## Tech Stack

- React 18
- TypeScript
- Zustand for centralized state management
- Tailwind CSS for styling
- Vite for development and production builds
- `@hello-pangea/dnd` for drag-and-drop interactions
- Lucide React for icons

## API Data

The app uses the public World Cup 2026 API:

- `https://worldcup26.ir/get/teams`
- `https://worldcup26.ir/get/groups`
- `https://worldcup26.ir/get/games`
- `https://worldcup26.ir/get/stadiums`

The data adapter normalizes API fields into strongly typed app models, including:

- teams and flags
- group standings
- match stage mapping
- live/upcoming match detection
- venue-local time conversion
- knockout match links such as `Winner Match 73`

## Local Development

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm start
```

Build for production:

```bash
npm run build
```

Preview the production build:

```bash
npm run preview
```

## GitHub Pages

This project is configured for deployment under the repository path:

```text
/-fifa-2026-bracket-predictor/
```

After pushing to GitHub, deploy the `dist` output through GitHub Pages or a GitHub Actions workflow.

## Author

Made by **Md Mizanur Rahman**.

- Email: [sohanjs.bd@gmail.com](mailto:sohanjs.bd@gmail.com)
- Portfolio: [https://mrsohan.netlify.app/](https://mrsohan.netlify.app/)
- GitHub: [https://github.com/SohanR](https://github.com/SohanR)
- LinkedIn: [https://www.linkedin.com/in/mizanurrahman](https://www.linkedin.com/in/mizanurrahman)

## Support and Contribution

If this project is useful, please give it a star on GitHub.

Contributions are welcome. You can fork the repository, make improvements, and open a pull request.
