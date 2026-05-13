const express = require("express");
const open = require("open");
const path = require("path");
const app = express();
const port = 4548;

const { Client } = require("ssh2");

app.use(express.static("public"));
app.use(express.urlencoded({ extended: true }));

app.get("/", (req, res) => {
  res.send(`
        <html>
        <head>
            <title>Hosting Tool</title>
            <style>
                body { font-family: sans-serif; padding: 40px; background: #f4f4f9; }
                textarea { width: 100%; height: 200px; padding: 10px; border-radius: 5px; border: 1px solid #ccc; }
                button { background: #007bff; color: white; padding: 10px 20px; border: none; border-radius: 5px; cursor: pointer; margin-top: 10px; }
                button:hover { background: #0056b3; }
                .input-container{
                    font-family:'Inter', sans-serif;
                    max-width: 60%;
                    margin: 20px 0;
                    text-align:"left";
                }
                label {
                    display: block;
                    margin-bottom: 8px;
                    font-weight: 500;
                    color: #4a5568;
                    font-size: 14px;
                }

                .input-wrapper {
                    position: relative;
                    display: flex;
                    align-items: center;
                    background: #ffffff;
                    border: 2px solid #e2e8f0;
                    border-radius: 12px;
                    padding: 4px 8px;
                    transition: all 0.3s ease;
                    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
                }

                .input-wrapper:focus-within {
                    border-color: #6366f1;
                    box-shadow: 0 0 0 4px rgba(99, 102, 241, 0.1);
                }

                input {
                    width: 100%;
                    padding: 12px 16px;
                    border: none;
                    outline: none;
                    font-size: 16px;
                    color: #1a202c;
                    background: transparent;
                }

                .ip-input-group {
                    display: flex;
                    width: 60%;
                    gap: 10px;
                    margin-bottom: 10px;
                    align-items: center;
                }

                .ip-input {
                    flex: 1;
                    padding: 10px;
                    border: 1px solid #ccc;
                    border-radius: 5px;
                    font-size: 14px;
                }

                .ip-input:focus {
                    outline: none;
                    border-color: #6366f1;
                    box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.1);
                }

                .btn-add, .btn-remove {
                    padding: 8px 12px;
                    background: #007bff;
                    color: white;
                    border: none;
                    border-radius: 5px;
                    cursor: pointer;
                    font-size: 14px;
                }

                .btn-remove {
                    background: #dc3545;
                }

                .btn-add:hover {
                    background: #0056b3;
                }

                .btn-remove:hover {
                    background: #c82333;
                }
            </style>
        </head>
        <body>
            <h2>Host Configuration</h2>
            <form action="/submit" method="POST" onkeydown="return event.key != 'Enter';">
                <p>Host:</p>
                <div id="ip-inputs">
                    <div class="ip-input-group">
                        <input type="text" name="ip_list" placeholder="192.168.x.x" class="ip-input" required>
                        <button type="button" onclick="addIpInput()" class="btn-add">+</button>
                    </div>
                </div>
                <br>
                <div class="input-container">
                <label for="endpoint">API Endpoint</label>
                <div class="input-wrapper">
                    <input 
                    type="url" 
                    id="endpoint" 
                    name="endpoint" 
                    placeholder="https://your-very-long-api-endpoint-link.com/v1/data"
                    autocomplete="off"
                    >
                </div>
                </div>
                <button type="submit">Process IPs</button>
            </form>
            <script>
                document.getElementById('mainForm').addEventListener('keydown', function(e) {
                    if (e.key === 'Enter') {
                        if (e.target.id !== 'endpoint') {
                            e.preventDefault();
                            return false;
                        }
                    }
                });
                function addIpInput(){
                    const container = document.getElementById("ip-inputs");
                    const newGroup = document.createElement("div");
                    newGroup.className = "ip-input-group";
                    newGroup.innerHTML = '<input type="text" name="ip_list" placeholder="192.168.x.x" class="ip-input"><button type="button" onclick="removeIpInput(this)" class="btn-remove">-</button>'
                    container.appendChild(newGroup);
                }

                function removeIpInput(button){
                    button.parentElement.remove();
                }
            </script>
        </body>
        </html>
    `);
});

app.post("/submit", async (req, res) => {
  const { rawIPs, endpoint } = req.body;

  const ipArray = [].concat(rawIPs || []);
  const finalIps = ipArray.map((ip) => ip.trim()).filter((ip) => ip !== "");
  console.log("Received IP:", finalIps);

  if (finalIps.length === 0) return res.redirect("/");

  const format_config = JSON.stringify({
    url: endpoint,
    enable: false,
    interval: 5,
  });

  let results = [];

  for (const ip of finalIps) {
    try {
      await runSshCommand(ip, format_config);
      console.log(`[${ip}] Processed successfully`);

      results.push(`<span style="color: green;">[${ip}] Success</span>`);
    } catch (err) {
      console.error(`[${ip}] >`, err.message);

      results.push(
        `<span style="color: red;">[${ip}] Failed: ${err.message}</span>`,
      );
    }
  }

  res.send(`
    <h3>Results of ${finalIps.length} Hosts:</h3>
    <div style="background: #eee; padding: 15px; border-radius: 8px; font-family: monospace; width: 600px;">
        ${results.join("<br>")}
    </div>
    <br>
    <button onclick="window.location.href='/'" style="padding: 10px 20px; cursor: pointer;">Back</button>
  `);
});

function runSshCommand(host, configContent) {
  return new Promise((resolve, reject) => {
    const conn = new Client();

    const timeout = setTimeout(() => {
      conn.destroy();
      reject(new Error("Overall Timeout (15s"));
    }, 15000);

    conn.on("ready", () => {
      // ใช้ SFTP เพื่อเขียนไฟล์ แทนการใช้ Shell Command (ปลอดภัยกว่า 100%)
      conn.sftp((err, sftp) => {
        if (err) {
          clearTimeout(timeout);
          conn.end();
          return reject(err);
        }

        const moveFile = sftp.createWriteStream("/api.txt");
        moveFile.on("close", () => {
          
        });
      });
    });
  });

  // return new Promise((resolve, reject) => {
  //   const conn = new Client();
  //   conn
  //     .on("ready", () => {
  //       console.log(`[${host}] Connected.`);

  //       const safeConfig = configContent.replace(/'/g, "'\"'\"'");
  //       const command = `printf '%s' '${safeConfig}' > /api.txt`;

  //       conn.exec(command, (err, stream) => {
  //         if (err) {
  //           conn.end();
  //           return reject(err);
  //         }

  //         stream
  //           .on("close", (code) => {
  //             console.log(`[${host}] Command closed with code : ${code}`);
  //             conn.end();
  //             if (code === 0) resolve(code);
  //             else reject(new Error(`Exit code ${code}`));
  //           })
  //           .on("data", (data) => {
  //             console.log(`STDOUT (${host}) : ` + data);
  //           });
  //         stream.stderr.on("data", (data) => {
  //           console.error(`STDERR (${host}): ` + data);
  //         });
  //       });
  //     })
  //     .on("error", (err) => {
  //       console.error(`[${host}] Connection Error: `, err.message);
  //       reject(err);
  //     })
  //     .connect({
  //       host: host,
  //       port: 22,
  //       username: "root",
  //       password: "027220245",
  //       readyTimeout: 10000,
  //     });
  // });
}

app.listen(port, async () => {
  console.log(`Tool running at http://localhost:${port}`);
  // await open(`http://localhost:${port}`);
  try {
  } catch (er) {
    console.log(`กรุณาเปิด Browser ไปที่ http://localhost:${port}`);
  }
});
