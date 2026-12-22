const snowflakes = Array.from({ length: 28 }, (_, index) => ({
  left: `${(index * 41 + 9) % 100}%`,
  delay: `${-((index * 11) % 17)}s`,
  duration: `${14 + ((index * 5) % 14)}s`,
  size: `${2 + (index % 3)}px`,
  opacity: 0.16 + (index % 4) * 0.07,
}))

export default function Atmosphere() {
  return (
    <div className="atmosphere" aria-hidden="true">
      <div className="aurora aurora-one" />
      <div className="aurora aurora-two" />
      <div className="bokeh bokeh-one" />
      <div className="bokeh bokeh-two" />
      <div className="bokeh bokeh-three" />
      <div className="bokeh bokeh-four" />
      {snowflakes.map((flake, index) => (
        <i
          className="snowflake"
          key={index}
          style={{
            left: flake.left,
            animationDelay: flake.delay,
            animationDuration: flake.duration,
            width: flake.size,
            height: flake.size,
            opacity: flake.opacity,
          }}
        />
      ))}
    </div>
  )
}
