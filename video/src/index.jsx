import React from "react"
import { Composition, registerRoot } from "remotion"
import { Showcase, Thumbnail, SHOWCASE_FRAMES } from "./Showcase"
import { FPS, W, H } from "./lib/brand"

const Root = () => (
  <>
    <Composition id="Showcase" component={Showcase} durationInFrames={SHOWCASE_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="Thumbnail" component={Thumbnail} durationInFrames={1} fps={FPS} width={W} height={H} />
  </>
)
registerRoot(Root)
