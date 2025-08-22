// main.js
// Flic Hub Studio script to communicate with Kasa devices
// This uses the Flic Hub SDK's net module

let KASA_DEVICES = [];

const net = require('net');


const subnet = '10.22.0.';
const port = 9999;
const timeout = 100;
const start = 1;
const end = 255;

function scan(ip) {
    const socket = new net.Socket();

    socket.on('connect', () => {
        console.log('✅ Open: ' + ip + ':' + port);
			KASA_DEVICES.push({name: "NA",ip: ip});
        socket.destroy();
			
    });

    socket.on('timeout', () => {
        socket.destroy();
    });

    socket.on('error', () => {
        // Ignore closed ports or unreachable hosts
    });

    socket.on('close', () => {
        // Optional: you can log here if needed
		//	console.log('CLOSE: ' + ip + ':' + port);
    });

    socket.connect(port, ip);
  //  console.log('Trying: ' + ip + ':' + port);
}

for (let i = start; i <= end; i++) {
    const ip = subnet + i;
    scan(ip);
}


function encrypt(string) {
    let key = 171;
    const length = Buffer.alloc(4);
    length.writeUInt32BE(string.length, 0);

    let result = length;
    for (let i = 0; i < string.length; i++) {
        const a = key ^ string.charCodeAt(i);
        key = a;
        const byte = Buffer.alloc(1);
        byte.writeUInt8(a, 0);
        result = Buffer.concat([result, byte]);
    }
    return result;
}

// Kasa decryption function
function decrypt(data) {
    let key = 171;
    let result = "";
    // Skip the first 4 bytes (length header)
    for (let i = 4; i < data.length; i++) {
        const a = key ^ data[i];
        key = data[i];
        result += String.fromCharCode(a);
    }
    return result;
}

// Function to send commands to Kasa device using Flic Hub's net module
function sendKasaCommand(ip, port, command, callback) {
    const socket = new net.Socket();

    socket.on('connect', () => {
        console.log('Connected to '+ip);
        const jsonCommand = JSON.stringify(command);
        const encryptedData = encrypt(jsonCommand);
        socket.write(encryptedData);
    });

    socket.on('data', (data) => {
        try {
            const decryptedResponse = decrypt(data);
            const jsonResponse = JSON.parse(decryptedResponse);
            callback(null, jsonResponse);
        } catch (error) {
            callback(error, null);
        }
        socket.destroy();
    });

    socket.on('error', (error) => {
        console.error('Socket error:', error);
        callback(error, null);
    });

    socket.on('close', () => {
        console.log('Connection closed '+ip);
			callback(null, null);
    });

    // Connect to the device
    socket.connect(port, ip);
}

function sendKasaCommandAsync(ip, port, command) {
    return new Promise((resolve, reject) => {
        sendKasaCommand(ip, port, command, (error, response) => {
            if (error) return reject(error);
            resolve(response);
        });
    });
}

async function CheckDeviceInfo(ip) {
    try {
        const response = await sendKasaCommandAsync(ip, 9999, {
            "system": {
                "get_sysinfo": {}
            }
        });
				console.log(`object from ${ip}`);
        const info = response?.system?.get_sysinfo;

        if (info && typeof info === 'object' && !Array.isArray(info)) {
            return info;
        } else {
            console.log(`Invalid info object from ${ip}`);
            return "";
        }
    } catch (error) {
        console.error('Error getting device info:', error);
        return "";
    }
}

async function DeviceSet(ip,state) {
    try {
        const response = await sendKasaCommandAsync(ip, 9999, {"system": {"set_relay_state": {"state": state}}});
        return response.system.get_sysinfo;
    } catch (error) {
        console.error('Error set device state:', error);
        return "";
    }
}


async function updateDeviceNames(devices) {
    for (const device of devices) {
        try {
					
            let info = await CheckDeviceInfo(device.ip);
					  
					console.log(`info ${device.ip}:`, info);
					  if (info == ""){
							device.name = "NA";
						}else if (info.alias !== "") {
                device.name = info.alias;
						}
        } catch (err) {
            console.error(`Failed to get alias for ${device.ip}:`, err);
        }
    }
}

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

(async () => {
	console.log("device names - before",JSON.stringify(KASA_DEVICES, null, 2));
    await delay(5000);  // Ждём 5 секунд
    console.log("device names - run",JSON.stringify(KASA_DEVICES, null, 2));

    await updateDeviceNames(KASA_DEVICES);  // Захватываем актуальный массив
    console.log(JSON.stringify(KASA_DEVICES, null, 2));
})();


const buttons = require('buttons');
let buttonDict = {};

let buts = buttons.getButtons();
for (let i = 0; i < buts.length; i++) {
    let button = buts[i];
    buttonDict[button.bdaddr] = button.name;
}



buttons.on('buttonSingleOrDoubleClickOrHold', (obj) => {
    const bdaddr = obj.bdaddr;
    const bt = buttonDict[bdaddr]

    console.log('Button :' + bt);


    if (obj.isSingleClick) {
        const plugs = KASA_DEVICES.filter(device =>
            device.name.toLowerCase().includes(bt.toLowerCase())
        );
        plugs.forEach(plug => {
					console.log('plug :' + plug.name+' '+plug.ip);
            (async () => {
                try {
                    const info = await CheckDeviceInfo(plug.ip);

									
                    let state = info.relay_state;
                    state = (state === 1) ? 0 : 1;

                    console.log("Relay state:", info.relay_state, state);
									const res = await DeviceSet(plug.ip,state);
                } catch (err) {
                    console.error("Error getting Kasa info:", err);
                }
            })();



        });
    }
    /*else if (obj.isDoubleClick) {
        // Double click - turn off
        sendKasaCommand(KASA_IP, KASA_PORT, {"system": {"set_relay_state": {"state": 0}}}, (error, response) => {
            if (!error) {
                console.log('Button', bdaddr, bname,'turned device OFF');
            }
        });
    } else if (obj.isHold) {
        // Hold - get device status
        sendKasaCommand(KASA_IP, KASA_PORT, {"system": {"get_sysinfo": {}}}, (error, response) => {
            if (!error) {
                console.log('Device status:', response.system.get_sysinfo.relay_state);
            }
        });
    }*/
});