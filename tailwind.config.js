module.exports = {
  content: ['./app/**/*.{js,jsx}', './components/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0e0e0e',
        shell: '#e7eef3',   // page background
        paper: '#eef3f8',   // main surface
        mist: '#dce6ee',    // soft cards
        mint: '#b5f19b',
        lilac: '#b9a8f7',
        live: '#2fe85c',    // chart line green
      },
      fontFamily: { sans: ['Outfit', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
};
