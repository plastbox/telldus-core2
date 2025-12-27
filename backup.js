const ftdi = require('../hello_world/hello.js');
const fs = require('fs');
const { Transform } = require('stream');

var mqtt = require('mqtt')
var client      = mqtt.connect('mqtt://localhost')

client.on('connect', function () {
        client.subscribe('presence', function (err) {
                if (!err) {
                        client.publish('presence', 'Hello mqtt')
                };
        });
});

client.on('message', function (topic, message) {
        // message is Buffer
        console.log(message.toString())
        //client.end()
});

const protocols = {};

fs.readdirSync('./protocols/').forEach((protocolFile) => {
        //console.log(protocolFile.substr(0, protocolFile.lastIndexOf('.')));
        protocols[protocolFile.substr(0, protocolFile.lastIndexOf('.'))] = require('./protocols/' + protocolFile);
});

ftdi.find(0x1781, 0x0c31, function(err, devices) {
        if(err) {
                throw(err);
        }
        if(devices.length === 0)        {
                console.log('Tellstick not found.');
                process.exit();
        }
        var td = new ftdi.FtdiDevice(devices[0]);
        var buf = Buffer.alloc(0);

        td.createReadStream()
                .pipe(require('binary-split')("\r\n"))
                .pipe(new Transform({
                        transform(msg, encoding, next) {
                                switch(msg.slice(0, 2).toString()) {
                                        case '+V':
                                                console.log('Firmware version:', msg.slice(2).toString());
                                                break;
                                        case '+W':
                                                var params = msg.slice(2).toString().split(';').filter(p=>!!p).reduce((carry, param) => {
                                                        var [key, val] = param.split(':');
                                                        carry[key] = val;
                                                        return carry;
                                                }, {});
                                                if(protocols[params.protocol]) {
                                                        //console.log(params.protocol, protocols[params.protocol].decodeData(params));
                                                        var parsed = protocols[params.protocol].decodeData(params);
                                                        this.push(JSON.stringify(parsed) + "\n");
                                                        client.publish('tellstick', JSON.stringify(parsed));
                                                }
                                                else {
                                                        console.log('No parser available', params);
                                                }
                                                break;
                                        default:
                                                console.log('data', msg.toString(), msg.toString('hex'));
                                                break;
                                }
                                next();
                        }
                })).pipe(process.stdout);

        td.open({
                baudrate: td.deviceSettings.productId == 0x0C31 ? 9600 : 4800,
                databits: 8,
                stopbits: 1,
                parity: 'none'
                }, function(err) {
                td.write(Buffer.from('V+'), function(err) {
                        if(err) { throw err; }
                        console.log('Version info requested');
                });

/*              var lastMethod;
                setInterval(() => {
                        if(lastMethod == protocols['arctech'].methods.TELLSTICK_TURNOFF) {
                                lastMethod = protocols['arctech'].methods.TELLSTICK_TURNON;
                        }
                        else {
                                lastMethod = protocols['arctech'].methods.TELLSTICK_TURNOFF;
                        }
                        var out = protocols['arctech'].getCommand({model:'selflearning', house: 15402826, unit: null, method: lastMethod, repeat:5});
                        out = Buffer.concat([out, Buffer.from([13, 10])]);
                        console.log('Sending:', out);
                        td.write(out, function(err) {
                                console.log('Device command sent', err);
                        });
                }, 2000);*/
        });
});

