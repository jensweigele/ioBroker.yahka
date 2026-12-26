/******/ (() => { // webpackBootstrap
/******/ 	"use strict";
/******/ 	var __webpack_modules__ = ({

/***/ "./shared/stateUsages.ts":
/*!*******************************!*\
  !*** ./shared/stateUsages.ts ***!
  \*******************************/
/***/ ((__unused_webpack_module, exports) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.collectStateUsages = collectStateUsages;
exports.handleStateUsagesMessage = handleStateUsagesMessage;
function record(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function name(value, fallback) {
    return typeof value.name === 'string' && value.name.trim() ? value.name : fallback;
}
function isId(value) {
    return typeof value === 'string' && value.trim().length > 0;
}
/** Collect the configured bindings without starting HomeKit, accessing states or executing conversions. */
function collectStateUsages(instance, config, request = {}) {
    const usages = [];
    let incomplete = false;
    const ids = request === null || request === void 0 ? void 0 : request.ids;
    if (ids !== undefined && (!Array.isArray(ids) || ids.some(id => typeof id !== 'string'))) {
        return { version: 1, usages, error: 'Invalid state ID filter' };
    }
    const wanted = ids === undefined ? null : new Set(ids);
    const objectId = `system.adapter.${instance}`;
    const link = `#tab-instances/config/${objectId}`;
    const de = (request === null || request === void 0 ? void 0 : request.lang) === 'de';
    const labels = de
        ? { device: 'Gerät', camera: 'Kamera', service: 'Dienst', characteristic: 'Merkmal', availability: 'Verfügbarkeit' }
        : { device: 'Device', camera: 'Camera', service: 'Service', characteristic: 'Characteristic', availability: 'Availability' };
    function inspectDevices(devices, camera) {
        if (devices === undefined)
            return;
        if (!Array.isArray(devices)) {
            incomplete = true;
            return;
        }
        devices.forEach((device, deviceIndex) => {
            if (!record(device)) {
                incomplete = true;
                return;
            }
            // Match Yahka's runtime: a bridge device is enabled unless explicitly false;
            // a camera and a characteristic need an enabled value.
            const deviceActive = camera ? Boolean(device.enabled) : device.enabled !== false;
            const deviceName = name(device, `${camera ? labels.camera : labels.device} ${deviceIndex + 1}`);
            if (!camera && Array.isArray(device.services) && isId(device.availableState)) {
                add(device.availableState, ['read'], [deviceName, labels.availability], deviceActive);
            }
            if (device.services == null)
                return;
            if (!Array.isArray(device.services)) {
                incomplete = true;
                return;
            }
            device.services.forEach((service, serviceIndex) => {
                if (!record(service)) {
                    incomplete = true;
                    return;
                }
                const serviceActive = deviceActive && service.enabled !== false;
                const serviceName = name(service, `${labels.service} ${serviceIndex + 1}`);
                if (!Array.isArray(service.characteristics)) {
                    if (serviceActive)
                        incomplete = true;
                    return;
                }
                service.characteristics.forEach((characteristic, characteristicIndex) => {
                    if (!record(characteristic)) {
                        incomplete = true;
                        return;
                    }
                    const active = serviceActive && Boolean(characteristic.enabled);
                    const where = [deviceName, serviceName, name(characteristic, `${labels.characteristic} ${characteristicIndex + 1}`)];
                    // Combine read/write access for a single ID within the same binding.
                    const references = new Map();
                    function use(id, ...access) {
                        if (!isId(id))
                            return;
                        let entry = references.get(id);
                        if (!entry)
                            references.set(id, entry = new Set());
                        access.forEach(value => entry.add(value));
                    }
                    const parameters = characteristic.inOutParameters;
                    switch (characteristic.inOutFunction) {
                        case 'ioBroker.State':
                        case 'ioBroker.State.Defered':
                        case 'ioBroker.State.OnlyACK':
                            use(parameters, 'read', 'write');
                            if (active && parameters != null && typeof parameters !== 'string')
                                incomplete = true;
                            break;
                        case 'ioBroker.MultiState':
                            if (typeof parameters === 'string') {
                                use(parameters, 'read', 'write');
                            }
                            else if (Array.isArray(parameters)) {
                                for (const entry of parameters) {
                                    if (!record(entry) || !('readState' in entry)) {
                                        if (active)
                                            incomplete = true;
                                        continue;
                                    }
                                    if (active && !isId(entry.readState))
                                        incomplete = true;
                                    use(entry.readState, 'read');
                                    use(entry.writeState || entry.readState, 'write');
                                    if (active && entry.writeState && !isId(entry.writeState))
                                        incomplete = true;
                                }
                            }
                            else if (active && parameters != null) {
                                incomplete = true;
                            }
                            break;
                        case 'ioBroker.homematic.WindowCovering.TargetPosition': {
                            const position = Array.isArray(parameters) ? parameters[0] : parameters;
                            if (isId(position)) {
                                use(position, 'read', 'write');
                                const working = Array.isArray(parameters) && parameters.length >= 2
                                    ? parameters[1]
                                    : [...position.split('.').slice(0, -1), 'WORKING'].join('.');
                                use(working, 'read');
                                if (active && !isId(working))
                                    incomplete = true;
                            }
                            else if (active && parameters != null && parameters !== '') {
                                incomplete = true;
                            }
                            break;
                        }
                        case 'ioBroker.homematic.Dimmer.On':
                        case 'ioBroker.homematic.Dimmer.Brightness':
                            if (record(parameters))
                                use(parameters.levelState, 'read', 'write');
                            else if (active && parameters != null)
                                incomplete = true;
                            break;
                        case 'const':
                        case undefined:
                        case '':
                            break;
                        default:
                            if (active)
                                incomplete = true;
                    }
                    for (const [id, access] of references)
                        add(id, [...access], where, active);
                });
            });
        });
    }
    function add(id, access, where, active) {
        if (!wanted || wanted.has(id))
            usages.push({ id, access, where, objectId, link, active });
    }
    if (!record(config)) {
        incomplete = true;
    }
    else {
        if (record(config.bridge))
            inspectDevices(config.bridge.devices, false);
        else if (config.bridge !== undefined)
            incomplete = true;
        inspectDevices(config.cameras, true);
    }
    return incomplete
        ? { version: 1, usages, error: 'Some Yahka bindings could not be read' }
        : { version: 1, usages };
}
/** Answer only StateUsages messages, leaving unrelated messages to the adapter. */
function handleStateUsagesMessage(adapter, obj) {
    if ((obj === null || obj === void 0 ? void 0 : obj.command) !== 'getStateUsages')
        return false;
    if (obj.callback) {
        adapter.sendTo(obj.from, obj.command, collectStateUsages(adapter.namespace, adapter.config, (obj.message || {})), obj.callback);
    }
    return true;
}


/***/ }),

/***/ "./stateUsagesCollector.ts":
/*!*********************************!*\
  !*** ./stateUsagesCollector.ts ***!
  \*********************************/
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
// Executed by js-controller via IPC when this adapter instance is stopped.
// No HomeKit initialization, credentials, direct database connection or state writes.
const stateUsages_1 = __webpack_require__(/*! ./shared/stateUsages */ "./shared/stateUsages.ts");
if (process.send) {
    let lastId = 0;
    function call(method, ...args) {
        return new Promise((resolve, reject) => {
            const id = ++lastId;
            const onReply = (message) => {
                if ((message === null || message === void 0 ? void 0 : message.type) !== 'reply' || message.id !== id)
                    return;
                process.removeListener('message', onReply);
                if (message.error)
                    reject(new Error('Controller could not read Yahka configuration'));
                else
                    resolve(message.result);
            };
            process.on('message', onReply);
            process.send({ type: 'call', id, method, args });
        });
    }
    function collect() {
        return __awaiter(this, void 0, void 0, function* () {
            const request = yield call('getRequest');
            if (typeof (request === null || request === void 0 ? void 0 : request.instance) !== 'string' || !/^yahka\.\d+$/.test(request.instance)) {
                return { version: 1, usages: [], error: 'Invalid Yahka instance' };
            }
            const object = yield call('getObject', `system.adapter.${request.instance}`);
            return (0, stateUsages_1.collectStateUsages)(request.instance, object === null || object === void 0 ? void 0 : object.native, request);
        });
    }
    function respond(result) {
        process.send({ type: 'result', result });
    }
    collect().then(respond, () => respond({ version: 1, usages: [], error: 'Could not read Yahka configuration' }));
}


/***/ })

/******/ 	});
/************************************************************************/
/******/ 	// The module cache
/******/ 	var __webpack_module_cache__ = {};
/******/ 	
/******/ 	// The require function
/******/ 	function __webpack_require__(moduleId) {
/******/ 		// Check if module is in cache
/******/ 		var cachedModule = __webpack_module_cache__[moduleId];
/******/ 		if (cachedModule !== undefined) {
/******/ 			return cachedModule.exports;
/******/ 		}
/******/ 		// Create a new module (and put it into the cache)
/******/ 		var module = __webpack_module_cache__[moduleId] = {
/******/ 			// no module.id needed
/******/ 			// no module.loaded needed
/******/ 			exports: {}
/******/ 		};
/******/ 	
/******/ 		// Execute the module function
/******/ 		__webpack_modules__[moduleId].call(module.exports, module, module.exports, __webpack_require__);
/******/ 	
/******/ 		// Return the exports of the module
/******/ 		return module.exports;
/******/ 	}
/******/ 	
/************************************************************************/
/******/ 	
/******/ 	// startup
/******/ 	// Load entry module and return exports
/******/ 	// This entry module is referenced by other modules so it can't be inlined
/******/ 	var __webpack_exports__ = __webpack_require__("./stateUsagesCollector.ts");
/******/ 	
/******/ })()
;
//# sourceMappingURL=stateUsagesCollector.js.map