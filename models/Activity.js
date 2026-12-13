class Activity {
    constructor() {
        this.name = null;
        this.type = null;
        this.startTime = null;
        this.endTime = null;
        this.handler = null;
    }

    setName(name) {
        this.name = name;
        return this;
    }

    getName() {
        return this.name;
    }

    setType(type) {
        this.type = type;
        return this;
    }

    getType() {
        return this.type;
    }

    setStartTime(startTime) {
        this.startTime = startTime;
        return this;
    }

    getStartTime() {
        return this.startTime;
    }

    setEndTime(endTime) {
        this.endTime = endTime;
        return this;
    }

    getEndTime() {
        return this.endTime;
    }

    setHandler(handler) {
        this.handler = handler;
        return this;
    }

    getHandler() {
        return this.handler;
    }
}

module.exports = Activity;
