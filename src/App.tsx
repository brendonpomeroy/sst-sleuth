import { useState } from "react";
import { LogViewer } from "./sst-dev-logs/LogViewer";
import { SplashScreen } from "./components/SplashScreen";

function App() {
  const [booting, setBooting] = useState(true);

  return (
    <>
      <LogViewer />
      {booting && <SplashScreen onFinish={() => setBooting(false)} />}
    </>
  );
}

export default App;
