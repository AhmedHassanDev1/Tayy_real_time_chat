export default function LogoMark({ size = 32 }) {
  return (
    <span className="lp-mark" style={{ width: size, height: size }} aria-hidden="true">
      <img src="/tayy-mark.png" alt="" width={size} height={size} draggable="false" style={{ width: "100%", height: "100%", borderRadius: "inherit", display: "block" }} />
    </span>
  )
}
